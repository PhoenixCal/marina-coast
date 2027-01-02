// Marina Coast phone system (Selena, 2026-12-28).
//
// Root cause of "she can't hear me even though she has it on Everyone
// and her microphone on, neither can I": voice chat used to be only
// two settings saved on the phone — no microphone was ever opened and
// no voice ever traveled between players. This module is the real
// thing: every device gets a phone profile (username, presence, mic,
// Everyone/Friends only), a People list with Add friend requests that
// pop up on the other player's screen to accept or decline, text
// messages, phone calls, and WebRTC signaling so voice chat and
// calls carry actual voices between the two phones.
//
// Identity: the shared tester link has no per-person login, so each
// device keeps a secret id in its own storage. The server maps that
// secret to a public profile id; only the public id and username are
// ever shown to other players, never the secret.

import { defineAction, z, type Ctx } from "./sdk-shim";
import { and, asc, desc, eq, gt, isNull, lt, or } from "drizzle-orm";
import * as schema from "./schema";
import { homeLabelOf, repairApartmentNumbers } from "./social";
import { isInappropriateUsername, INAPPROPRIATE_USERNAME_MESSAGE } from "./username-filter";
import { sendPushTo } from "./push";

// Standalone hosting: the creator username comes from the host's
// CREATOR_USERNAME env (live value: Phoenix, already registered).
// Only that account's phone profile shows the Creator badge; the
// server in index.ts binds every phone profile to its signed-in
// account, so nobody else can take the creator username.
const CREATOR_USERNAME = (process.env.CREATOR_USERNAME ?? "Phoenix").trim().toLowerCase();
const isCreatorName = (usernameLower: string | undefined) =>
  CREATOR_USERNAME !== "" && usernameLower === CREATOR_USERNAME;

const ONLINE_MS = 45_000;
const RING_MS = 60_000;
const SIGNAL_KEEP_MS = 120_000;
// Messages clear after two days (Selena, 2026-12-28) so Public Chat
// and texts never eat the database storage.
const MESSAGE_KEEP_MS = 2 * 24 * 60 * 60 * 1000;

type Profile = typeof schema.phoneProfiles.$inferSelect;

const deviceSecret = z.string().trim().min(16).max(128);
const publicId = z.string().trim().min(8).max(128);

async function profileForSecret(ctx: Ctx, secret: string): Promise<Profile | null> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.phoneProfiles)
    .where(eq(schema.phoneProfiles.deviceSecret, secret))
    .limit(1);
  return row ?? null;
}

async function requireProfile(ctx: Ctx, secret: string): Promise<Profile> {
  const profile = await profileForSecret(ctx, secret);
  if (!profile) throw new Error("Your phone is still setting up — give it a second and try again.");
  return profile;
}

async function uniqueUsername(ctx: Ctx, wanted: string, exceptPublicId?: string): Promise<string> {
  const db = ctx.db<typeof schema>();
  const base = wanted.trim().slice(0, 40) || "Player";
  for (let n = 1; n < 1000; n += 1) {
    const candidate = n === 1 ? base : `${base} ${n}`;
    const [taken] = await db
      .select()
      .from(schema.phoneProfiles)
      .where(eq(schema.phoneProfiles.usernameLower, candidate.toLowerCase()))
      .limit(1);
    if (!taken || taken.publicId === exceptPublicId) return candidate;
  }
  return `${base} ${Date.now() % 100000}`;
}

async function usernameTakenByOther(ctx: Ctx, wanted: string, exceptPublicId: string): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [taken] = await db
    .select()
    .from(schema.phoneProfiles)
    .where(eq(schema.phoneProfiles.usernameLower, wanted.trim().toLowerCase()))
    .limit(1);
  return Boolean(taken && taken.publicId !== exceptPublicId);
}

const pairOf = (a: string, b: string): [string, string] => (a < b ? [a, b] : [b, a]);

async function areFriends(ctx: Ctx, a: string, b: string): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const [x, y] = pairOf(a, b);
  const [row] = await db
    .select()
    .from(schema.friendships)
    .where(and(eq(schema.friendships.aPublicId, x), eq(schema.friendships.bPublicId, y)))
    .limit(1);
  return Boolean(row);
}

const isMuted = (profile: Profile) => profile.muted === 1;
const isKicked = (profile: Profile) => profile.kicked === 1;

/** Creator moderation, enforced on the server for every social
 *  action (Selena, 2026-12-28): a muted player's mic is forced off
 *  and they cannot post, text, or call; a kicked player is off the
 *  social server until Phoenix lets them back in. */
function assertCanTalk(me: Profile) {
  if (isKicked(me)) {
    throw new Error("You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe. You cannot chat, text, call, or use voice chat unless Phoenix lets you back in.");
  }
  if (isMuted(me)) {
    throw new Error("Phoenix, the Creator, muted you for breaking the rules. Your microphone is off and you cannot post in Public Chat, send texts, or call until Phoenix unmutes you.");
  }
}

function assertTargetReachable(them: Profile) {
  if (isKicked(them)) {
    throw new Error(`${them.username} was kicked off the Marina Coast server and cannot be reached right now.`);
  }
}

const snippet = (body: string) => body.length > 120 ? `${body.slice(0, 117)}...` : body;
/** Tagging: @everyone tags all; @[Username] or @Username tags one. */
function tagInfo(body: string, username: string) {
  const lower = body.toLowerCase();
  const mentionsEveryone = /(^|\s)@everyone\b/.test(lower);
  const taggedMe = mentionsEveryone || lower.includes(`@[${username.toLowerCase()}]`) ||
    new RegExp(`(^|\\s)@${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(body);
  return { mentionsEveryone, taggedMe };
}

// --- Group calls (Selena, 2027-01-01) ------------------------------
// A call is caller + callee + up to FOUR added specific people.
// participants JSON: [{id, status, invitedAt}] with per-person
// ringing/accepted/declined/left/missed. Open voice chat ("voice"
// room, Everyone/Friends only) is separate and unchanged.
type CallParticipant = { id: string; status: "ringing" | "accepted" | "declined" | "left" | "missed"; invitedAt: number };
type PhoneCall = typeof schema.phoneCalls.$inferSelect;
function participantsOf(call: PhoneCall): CallParticipant[] {
  try {
    const parsed = JSON.parse(call.participants || "[]") as CallParticipant[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch { /* fall through to legacy pair */ }
  return [
    { id: call.callerPublicId, status: "accepted", invitedAt: call.createdAt.getTime() },
    { id: call.calleePublicId, status: call.status === "accepted" ? "accepted" : "ringing", invitedAt: call.createdAt.getTime() },
  ];
}
const activeParts = (call: PhoneCall) => participantsOf(call).filter((x) => x.status === "accepted" || x.status === "ringing");
async function liveCalls(ctx: Ctx): Promise<PhoneCall[]> {
  const db = ctx.db<typeof schema>();
  return db.select().from(schema.phoneCalls)
    .where(or(eq(schema.phoneCalls.status, "ringing"), eq(schema.phoneCalls.status, "accepted")))
    .orderBy(desc(schema.phoneCalls.id)).limit(50);
}
async function busyInCall(ctx: Ctx, publicId: string, exceptCallId?: number): Promise<boolean> {
  const calls = await liveCalls(ctx);
  return calls.some((c) => c.id !== exceptCallId && activeParts(c).some((x) => x.id === publicId));
}

/** Ringing calls nobody answered become missed; old signals age out;
 *  Public Chat messages and texts older than two days are cleared. */
let lastTidyAt = 0;
async function tidyPhone(ctx: Ctx) {
  // Hourly is plenty for 2-day message clearing; running deletes on
  // every 3-second poll was needless database work.
  if (Date.now() - lastTidyAt < 60 * 60 * 1000) return;
  lastTidyAt = Date.now();
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  const ringing = await db
    .select()
    .from(schema.phoneCalls)
    .where(eq(schema.phoneCalls.status, "ringing"));
  for (const call of ringing) {
    if (now - call.createdAt.getTime() > RING_MS) {
      await db
        .update(schema.phoneCalls)
        .set({ status: "missed", endedAt: new Date() })
        .where(eq(schema.phoneCalls.id, call.id));
    }
  }
  await db
    .delete(schema.callSignals)
    .where(lt(schema.callSignals.createdAt, new Date(now - SIGNAL_KEEP_MS)));
  const messageCutoff = new Date(now - MESSAGE_KEEP_MS);
  await db
    .delete(schema.publicChatMessages)
    .where(lt(schema.publicChatMessages.createdAt, messageCutoff));
  await db
    .delete(schema.textMessages)
    .where(lt(schema.textMessages.createdAt, messageCutoff));
}

const personShape = z.object({
  id: z.string(),
  username: z.string(),
  isCreator: z.boolean(),
  online: z.boolean(),
  micOn: z.boolean(),
  audience: z.enum(["everyone", "friends"]),
  relation: z.enum(["friend", "requested", "incoming", "none"]),
  // Where this person lives, labeled with them (Selena, 2026-12-29).
  homeLabel: z.string(),
  unread: z.number(),
  // Moderation state, only filled in for the Creator's own list.
  muted: z.boolean(),
  kicked: z.boolean(),
});

export const phoneActions = {
  phoneRegister: defineAction({
    description:
      "Sets up this device's Marina Coast 18 Pro phone profile (everyone gets one automatically) or changes its username. The username shows in the Friends tab; the registered creator username Phoenix shows a Creator badge and cannot be taken by anyone else.",
    request: z.object({
      deviceSecret,
      username: z.string().trim().min(1).max(40).optional(),
      suggestedUsername: z.string().trim().max(40).optional(),
    }),
    response: z.object({
      id: z.string(),
      username: z.string(),
      narration: z.string(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await profileForSecret(ctx, args.deviceSecret);
      if (!existing) {
        // The creator username Phoenix is locked to its registered
        // owner: automatic setup never assigns it (every device on
        // the shared save would otherwise claim it), and once it is
        // registered the unique-username rule keeps everyone else
        // from taking it. Only typing it explicitly claims it, and
        // only while it is still free.
        if (args.username && isInappropriateUsername(args.username)) {
          throw new Error(INAPPROPRIATE_USERNAME_MESSAGE);
        }
        const suggested = isCreatorName(args.suggestedUsername?.trim().toLowerCase())
          || (args.suggestedUsername && isInappropriateUsername(args.suggestedUsername))
          ? "Player"
          : args.suggestedUsername;
        const wanted = args.username ?? suggested ?? "Player";
        const username = await uniqueUsername(ctx, wanted);
        const id = crypto.randomUUID();
        await db.insert(schema.phoneProfiles).values({
          publicId: id,
          deviceSecret: args.deviceSecret,
          username,
          usernameLower: username.toLowerCase(),
          lastSeenAt: new Date(),
        });
        ctx.invalidateQueries();
        return {
          id,
          username,
          narration: `Your Marina Coast 18 Pro phone is ready, ${username}. Everyone gets one automatically. Open the Friends tab to see every player and add friends, and the Phone tab to text and call them.`,
        };
      }
      await db
        .update(schema.phoneProfiles)
        .set({ lastSeenAt: new Date() })
        .where(eq(schema.phoneProfiles.publicId, existing.publicId));
      if (args.username && args.username !== existing.username) {
        if (isInappropriateUsername(args.username)) {
          throw new Error(INAPPROPRIATE_USERNAME_MESSAGE);
        }
        if (await usernameTakenByOther(ctx, args.username, existing.publicId)) {
          throw new Error(`The username ${args.username} is already taken by another player — pick a different one.`);
        }
        await db
          .update(schema.phoneProfiles)
          .set({ username: args.username, usernameLower: args.username.toLowerCase() })
          .where(eq(schema.phoneProfiles.publicId, existing.publicId));
        ctx.invalidateQueries();
        return {
          id: existing.publicId,
          username: args.username,
          narration: `Done — your username is now ${args.username}. That is what other players see in the Friends tab, next to the Add button.`,
        };
      }
      return { id: existing.publicId, username: existing.username, narration: `Your phone is ready, ${existing.username}.` };
    },
  }),

  phoneSync: defineAction({
    description:
      "Keeps this player's phone presence current (online, mic, Everyone/Friends only) and returns the Friends list of every player, friend-request popups, incoming/active calls, unread texts, and voice signals waiting for this phone.",
    request: z.object({
      deviceSecret,
      micOn: z.boolean(),
      audience: z.enum(["everyone", "friends"]),
      sinceSignalId: z.number().int().min(0),
    }),
    response: z.object({
      me: z.object({ id: z.string(), username: z.string(), isCreator: z.boolean(), muted: z.boolean(), kicked: z.boolean() }),
      people: z.array(personShape),
      incomingRequests: z.array(z.object({ id: z.number(), fromId: z.string(), fromUsername: z.string(), fromIsCreator: z.boolean() })),
      incomingCall: z.object({ id: z.number(), fromId: z.string(), fromUsername: z.string(), groupNames: z.array(z.string()) }).nullable(),
      activeCall: z
        .object({
          id: z.number(),
          withId: z.string(),
          withUsername: z.string(),
          status: z.enum(["ringing", "accepted"]),
          iAmCaller: z.boolean(),
          myStatus: z.enum(["ringing", "accepted", "declined", "left", "missed"]),
          isGroup: z.boolean(),
          canAddMore: z.boolean(),
          participants: z.array(z.object({ id: z.string(), username: z.string(), status: z.enum(["ringing", "accepted", "declined", "left", "missed"]) })),
        })
        .nullable(),
      unreadTexts: z.array(z.object({ id: z.number(), fromId: z.string(), fromUsername: z.string(), body: z.string() })),
      publicChat: z.array(z.object({
        id: z.number(), fromId: z.string(), username: z.string(), isCreator: z.boolean(),
        body: z.string(), mine: z.boolean(), at: z.number(),
        replyToId: z.number().nullable(), replyToUsername: z.string(), replyToBody: z.string(),
        mentionsEveryone: z.boolean(), taggedMe: z.boolean(),
      })),
      reports: z.array(z.object({
        id: z.number(), reporterUsername: z.string(), kind: z.enum(["public", "text"]),
        messageId: z.number(), reportedUsername: z.string(), body: z.string(), at: z.number(),
      })),
      signals: z.array(
        z.object({
          id: z.number(),
          room: z.string(),
          fromId: z.string(),
          kind: z.enum(["offer", "answer", "ice"]),
          payload: z.string(),
        }),
      ),
      latestSignalId: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      await tidyPhone(ctx);
      const silenced = isMuted(me) || isKicked(me);
      // Presence write at most once a minute (or when mic/audience
      // actually changes) so an unchanged poll leaves the shared
      // save byte-identical and nothing is re-uploaded.
      const micOn = !silenced && args.micOn ? 1 : 0;
      if (
        Date.now() - me.lastSeenAt.getTime() > 60_000 ||
        me.micOn !== micOn ||
        me.audience !== args.audience
      ) {
        await db
          .update(schema.phoneProfiles)
          .set({ lastSeenAt: new Date(), micOn, audience: args.audience })
          .where(eq(schema.phoneProfiles.publicId, me.publicId));
      }

      const profiles = await db
        .select()
        .from(schema.phoneProfiles)
        .orderBy(desc(schema.phoneProfiles.lastSeenAt))
        .limit(500);
      // Repair any missing/duplicated apartment numbers so every
      // Friends-list home label is correct; writes only on change.
      await repairApartmentNumbers(ctx, profiles);
      const byId = new Map(profiles.map((p) => [p.publicId, p]));
      const friendRows = await db
        .select()
        .from(schema.friendships)
        .where(or(eq(schema.friendships.aPublicId, me.publicId), eq(schema.friendships.bPublicId, me.publicId)));
      const friendIds = new Set(
        friendRows.map((f) => (f.aPublicId === me.publicId ? f.bPublicId : f.aPublicId)),
      );
      const pending = await db
        .select()
        .from(schema.friendRequests)
        .where(
          and(
            eq(schema.friendRequests.status, "pending"),
            or(eq(schema.friendRequests.fromPublicId, me.publicId), eq(schema.friendRequests.toPublicId, me.publicId)),
          ),
        )
        .orderBy(asc(schema.friendRequests.id));
      const requestedIds = new Set(pending.filter((r) => r.fromPublicId === me.publicId).map((r) => r.toPublicId));
      const incoming = pending.filter((r) => r.toPublicId === me.publicId);
      const incomingIds = new Set(incoming.map((r) => r.fromPublicId));

      const unread = await db
        .select()
        .from(schema.textMessages)
        .where(and(eq(schema.textMessages.toPublicId, me.publicId), isNull(schema.textMessages.readAt)))
        .orderBy(asc(schema.textMessages.id))
        .limit(50);
      const unreadByFrom = new Map<string, number>();
      for (const t of unread) unreadByFrom.set(t.fromPublicId, (unreadByFrom.get(t.fromPublicId) ?? 0) + 1);

      const now = Date.now();
      const people = profiles
        .filter((p) => p.publicId !== me.publicId)
        .map((p) => ({
          id: p.publicId,
          username: p.username,
          isCreator: isCreatorName(p.usernameLower),
          online: now - p.lastSeenAt.getTime() < ONLINE_MS,
          micOn: p.micOn === 1,
          audience: p.audience,
          relation: (friendIds.has(p.publicId)
            ? "friend"
            : incomingIds.has(p.publicId)
              ? "incoming"
              : requestedIds.has(p.publicId)
                ? "requested"
                : "none") as "friend" | "requested" | "incoming" | "none",
          homeLabel: homeLabelOf(p),
          unread: unreadByFrom.get(p.publicId) ?? 0,
          muted: isCreatorName(me.usernameLower) ? isMuted(p) : false,
          kicked: isCreatorName(me.usernameLower) ? isKicked(p) : false,
        }));

      const allLive = await liveCalls(ctx);
      // Expire unanswered group invitations after a minute (write
      // only when something actually changed — quota guard).
      for (const c of allLive) {
        const parts = participantsOf(c);
        let changed = false;
        for (const part of parts) {
          if (part.status === "ringing" && now - part.invitedAt > RING_MS && c.status === "accepted") {
            part.status = "missed"; changed = true;
          }
        }
        if (changed) {
          await db.update(schema.phoneCalls).set({ participants: JSON.stringify(parts) }).where(eq(schema.phoneCalls.id, c.id));
          c.participants = JSON.stringify(parts);
        }
      }
      const current = allLive.find((c) => activeParts(c).some((x) => x.id === me.publicId));
      let incomingCall: { id: number; fromId: string; fromUsername: string; groupNames: string[] } | null = null;
      let activeCall: {
        id: number; withId: string; withUsername: string;
        status: "ringing" | "accepted"; iAmCaller: boolean;
        myStatus: CallParticipant["status"]; isGroup: boolean; canAddMore: boolean;
        participants: { id: string; username: string; status: CallParticipant["status"] }[];
      } | null = null;
      if (current && (current.status === "ringing" || current.status === "accepted")) {
        const parts = participantsOf(current);
        const mine = parts.find((x) => x.id === me.publicId)!;
        const others = parts.filter((x) => x.id !== me.publicId && (x.status === "accepted" || x.status === "ringing"));
        const iAmCaller = current.callerPublicId === me.publicId;
        const otherNames = others.map((x) => byId.get(x.id)?.username ?? "another player");
        if (mine.status === "ringing" && !iAmCaller) {
          incomingCall = {
            id: current.id,
            fromId: current.callerPublicId,
            fromUsername: byId.get(current.callerPublicId)?.username ?? "another player",
            groupNames: otherNames,
          };
        }
        activeCall = {
          id: current.id,
          withId: others[0]?.id ?? current.callerPublicId,
          withUsername: otherNames.join(", ") || "another player",
          status: current.status, iAmCaller,
          myStatus: mine.status,
          isGroup: parts.filter((x) => x.status === "accepted" || x.status === "ringing").length > 2,
          canAddMore: mine.status === "accepted" && parts.length < 6,
          participants: parts.map((x) => ({ id: x.id, username: byId.get(x.id)?.username ?? "another player", status: x.status })),
        };
      }

      const signalRows = await db
        .select()
        .from(schema.callSignals)
        .where(
          and(
            eq(schema.callSignals.toPublicId, me.publicId),
            gt(schema.callSignals.id, args.sinceSignalId),
            gt(schema.callSignals.createdAt, new Date(now - SIGNAL_KEEP_MS)),
          ),
        )
        .orderBy(asc(schema.callSignals.id))
        .limit(80);
      const latestSignalId = signalRows.length > 0
        ? signalRows[signalRows.length - 1]!.id
        : args.sinceSignalId;

      const chatRows = await db
        .select()
        .from(schema.publicChatMessages)
        .orderBy(desc(schema.publicChatMessages.id))
        .limit(50);
      const publicChat = chatRows.reverse().map((m) => ({
        id: m.id,
        fromId: m.fromPublicId,
        username: m.username,
        isCreator: isCreatorName(m.username.toLowerCase()),
        body: m.body,
        mine: m.fromPublicId === me.publicId,
        at: m.createdAt.getTime(),
        replyToId: m.replyToId,
        replyToUsername: m.replyToUsername,
        replyToBody: m.replyToBody,
        ...tagInfo(m.body, me.username),
      }));
      const reports = isCreatorName(me.usernameLower)
        ? (await db.select().from(schema.messageReports).orderBy(desc(schema.messageReports.id)).limit(50))
            .map((r) => ({
              id: r.id, reporterUsername: r.reporterUsername, kind: r.kind,
              messageId: r.messageId, reportedUsername: r.reportedUsername,
              body: r.body, at: r.createdAt.getTime(),
            }))
        : [];

      return {
        me: { id: me.publicId, username: me.username, isCreator: isCreatorName(me.usernameLower), muted: isMuted(me), kicked: isKicked(me) },
        publicChat,
        reports,
        people,
        incomingRequests: incoming.map((r) => ({
          id: r.id,
          fromId: r.fromPublicId,
          fromUsername: byId.get(r.fromPublicId)?.username ?? "another player",
          fromIsCreator: isCreatorName(byId.get(r.fromPublicId)?.usernameLower),
        })),
        incomingCall,
        activeCall,
        unreadTexts: unread.slice(-20).map((t) => ({
          id: t.id,
          fromId: t.fromPublicId,
          fromUsername: byId.get(t.fromPublicId)?.username ?? "another player",
          body: t.body,
        })),
        signals: signalRows.map((s) => ({
          id: s.id, room: s.room, fromId: s.fromPublicId, kind: s.kind, payload: s.payload,
        })),
        latestSignalId,
      };
    },
  }),

  sendFriendRequest: defineAction({
    description: "Sends a friend request from the Friends tab; a chime and a popup go to that player automatically for them to accept or decline.",
    request: z.object({ deviceSecret, toId: publicId }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      assertCanTalk(me);
      if (args.toId === me.publicId) throw new Error("That is you — you cannot add yourself.");
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      assertTargetReachable(them);
      if (await areFriends(ctx, me.publicId, them.publicId)) {
        return { narration: `You and ${them.username} are already friends.` };
      }
      const pending = await db
        .select()
        .from(schema.friendRequests)
        .where(and(eq(schema.friendRequests.status, "pending"), eq(schema.friendRequests.fromPublicId, me.publicId), eq(schema.friendRequests.toPublicId, them.publicId)))
        .limit(1);
      if (pending.length > 0) {
        return { narration: `Your friend request to ${them.username} is already sent — a chime and a popup went to them, and they can accept or decline it.` };
      }
      // If they already asked me, accepting is the friendly answer.
      const theirs = await db
        .select()
        .from(schema.friendRequests)
        .where(and(eq(schema.friendRequests.status, "pending"), eq(schema.friendRequests.fromPublicId, them.publicId), eq(schema.friendRequests.toPublicId, me.publicId)))
        .limit(1);
      if (theirs[0]) {
        const [a, b] = pairOf(me.publicId, them.publicId);
        await db.batch([
          db.update(schema.friendRequests).set({ status: "accepted", respondedAt: new Date() }).where(eq(schema.friendRequests.id, theirs[0].id)),
          db.insert(schema.friendships).values({ aPublicId: a, bPublicId: b }),
        ]);
        ctx.invalidateQueries();
        return { narration: `${them.username} had already sent you a friend request, so now you are friends. You can text and call each other from your phone.` };
      }
      await db.insert(schema.friendRequests).values({ fromPublicId: me.publicId, toPublicId: them.publicId });
      ctx.invalidateQueries();
      return {
        narration: `Friend request sent to ${them.username}. A chime and a popup go to them automatically — ${me.username} has added you — and they can accept or decline it.`,
      };
    },
  }),

  respondFriendRequest: defineAction({
    description: "Accepts or declines a friend request that popped up on this player's screen.",
    request: z.object({ deviceSecret, requestId: z.number().int().positive(), accept: z.boolean() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      const [req] = await db.select().from(schema.friendRequests).where(eq(schema.friendRequests.id, args.requestId)).limit(1);
      if (!req || req.toPublicId !== me.publicId || req.status !== "pending") {
        throw new Error("That friend request is not waiting anymore.");
      }
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, req.fromPublicId)).limit(1);
      const name = them?.username ?? "that player";
      if (!args.accept) {
        await db.update(schema.friendRequests).set({ status: "declined", respondedAt: new Date() }).where(eq(schema.friendRequests.id, req.id));
        ctx.invalidateQueries();
        return { narration: `You declined ${name}'s friend request. No hard feelings — they can ask again another time.` };
      }
      const [a, b] = pairOf(me.publicId, req.fromPublicId);
      const already = await areFriends(ctx, me.publicId, req.fromPublicId);
      if (already) {
        await db.update(schema.friendRequests).set({ status: "accepted", respondedAt: new Date() }).where(eq(schema.friendRequests.id, req.id));
      } else {
        await db.batch([
          db.update(schema.friendRequests).set({ status: "accepted", respondedAt: new Date() }).where(eq(schema.friendRequests.id, req.id)),
          db.insert(schema.friendships).values({ aPublicId: a, bPublicId: b }),
        ]);
      }
      ctx.invalidateQueries();
      return { narration: `You accepted — you and ${name} are friends now. Text or call ${name} any time from your Phone tab.` };
    },
  }),

  sendText: defineAction({
    description: "Sends a text message from this player's Marina Coast 18 Pro phone to another player.",
    request: z.object({ deviceSecret, toId: publicId, body: z.string().trim().min(1).max(1000), replyToId: z.number().int().positive().optional() }),
    response: z.object({ narration: z.string(), messageId: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      assertCanTalk(me);
      if (args.toId === me.publicId) throw new Error("That is your own number — pick someone else to text.");
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      assertTargetReachable(them);
      let reply: { replyToId: number | null; replyToUsername: string; replyToBody: string } =
        { replyToId: null, replyToUsername: "", replyToBody: "" };
      if (args.replyToId) {
        const [orig] = await db.select().from(schema.textMessages).where(eq(schema.textMessages.id, args.replyToId)).limit(1);
        if (orig && ((orig.fromPublicId === me.publicId && orig.toPublicId === them.publicId) ||
            (orig.fromPublicId === them.publicId && orig.toPublicId === me.publicId))) {
          reply = {
            replyToId: orig.id,
            replyToUsername: orig.fromPublicId === me.publicId ? me.username : them.username,
            replyToBody: snippet(orig.body),
          };
        }
      }
      const [row] = await db
        .insert(schema.textMessages)
        .values({ fromPublicId: me.publicId, toPublicId: them.publicId, body: args.body, ...reply })
        .returning({ id: schema.textMessages.id });
      // Real phone notification (Selena, 2026-12-29): buzz their
      // actual phone, even with the game closed.
      await sendPushTo(ctx, them.publicId, {
        title: `Marina Coast text from ${me.username}`,
        body: snippet(args.body),
        tag: "marina-text",
      });
      ctx.invalidateQueries();
      return { narration: `Text sent to ${them.username}: ${args.body}`, messageId: row?.id ?? 0 };
    },
  }),

  getTexts: defineAction({
    description: "Reads the text conversation with one player and marks their texts to you as read.",
    request: z.object({ deviceSecret, withId: publicId }),
    response: z.object({
      withUsername: z.string(),
      messages: z.array(z.object({
        id: z.number(), mine: z.boolean(), body: z.string(), at: z.number(),
        replyToId: z.number().nullable(), replyToUsername: z.string(), replyToBody: z.string(),
        mentionsEveryone: z.boolean(), taggedMe: z.boolean(),
      })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.withId)).limit(1);
      const rows = await db
        .select()
        .from(schema.textMessages)
        .where(
          or(
            and(eq(schema.textMessages.fromPublicId, me.publicId), eq(schema.textMessages.toPublicId, args.withId)),
            and(eq(schema.textMessages.fromPublicId, args.withId), eq(schema.textMessages.toPublicId, me.publicId)),
          ),
        )
        .orderBy(asc(schema.textMessages.id))
        .limit(200);
      const unreadIds = rows.filter((r) => r.toPublicId === me.publicId && r.readAt === null).map((r) => r.id);
      for (const id of unreadIds) {
        await db.update(schema.textMessages).set({ readAt: new Date() }).where(eq(schema.textMessages.id, id));
      }
      if (unreadIds.length > 0) ctx.invalidateQueries();
      return {
        withUsername: them?.username ?? "another player",
        messages: rows.map((r) => ({
          id: r.id, mine: r.fromPublicId === me.publicId, body: r.body, at: r.createdAt.getTime(),
          replyToId: r.replyToId, replyToUsername: r.replyToUsername, replyToBody: r.replyToBody,
          ...tagInfo(r.body, me.username),
        })),
      };
    },
  }),

  startCall: defineAction({
    description: "Calls another player on the in-game phone; their phone rings with Answer and Decline buttons.",
    request: z.object({ deviceSecret, toId: publicId }),
    response: z.object({ narration: z.string(), callId: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      await tidyPhone(ctx);
      assertCanTalk(me);
      if (args.toId === me.publicId) throw new Error("That is your own number — pick someone else to call.");
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      assertTargetReachable(them);
      if (isMuted(them)) throw new Error(`${them.username} is muted by Phoenix, the Creator, and cannot take calls right now.`);
      if (await busyInCall(ctx, me.publicId) || await busyInCall(ctx, them.publicId)) {
        throw new Error("One of you is already on a call — finish that call first. On your call you can add up to four specific people with Add to this call.");
      }
      const nowMs = Date.now();
      const [row] = await db
        .insert(schema.phoneCalls)
        .values({
          callerPublicId: me.publicId, calleePublicId: them.publicId,
          participants: JSON.stringify([
            { id: me.publicId, status: "accepted", invitedAt: nowMs },
            { id: them.publicId, status: "ringing", invitedAt: nowMs },
          ]),
        })
        .returning({ id: schema.phoneCalls.id });
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast call",
        body: `${me.username} is calling you. Open Marina Coast to answer.`,
        tag: "marina-call",
      });
      ctx.invalidateQueries();
      const online = Date.now() - them.lastSeenAt.getTime() < ONLINE_MS;
      return {
        narration: online
          ? `Calling ${them.username}… their phone is ringing. When they answer, you will hear each other.`
          : `Calling ${them.username}… they do not look online right now, so it may ring out. They will see the missed call.`,
        callId: row?.id ?? 0,
      };
    },
  }),

  respondCall: defineAction({
    description: "Answers or declines an incoming phone or group call, or leaves/ends the current call. Leaving a group call keeps it going for everyone else.",
    request: z.object({
      deviceSecret,
      callId: z.number().int().positive(),
      action: z.enum(["answer", "decline", "end"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      const [call] = await db.select().from(schema.phoneCalls).where(eq(schema.phoneCalls.id, args.callId)).limit(1);
      if (!call) throw new Error("That call is not yours anymore.");
      const parts = participantsOf(call);
      const mine = parts.find((x) => x.id === me.publicId);
      if (!mine || (mine.status !== "ringing" && mine.status !== "accepted")) {
        throw new Error("That call is not yours anymore.");
      }
      const nameOf = async (id: string) => {
        const [row] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, id)).limit(1);
        return row?.username ?? "another player";
      };
      const otherNames: string[] = [];
      for (const x of parts) {
        if (x.id !== me.publicId && (x.status === "accepted" || x.status === "ringing")) otherNames.push(await nameOf(x.id));
      }
      const groupText = otherNames.length > 1 ? `the group call with ${otherNames.join(", ")}` : `the call with ${otherNames[0] ?? "the other player"}`;
      if (args.action === "answer") {
        assertCanTalk(me);
        if (mine.status !== "ringing") throw new Error("That call is not ringing anymore.");
        mine.status = "accepted";
        await db.update(schema.phoneCalls)
          .set({ status: "accepted", answeredAt: call.answeredAt ?? new Date(), participants: JSON.stringify(parts) })
          .where(eq(schema.phoneCalls.id, call.id));
        ctx.invalidateQueries();
        return { narration: otherNames.length > 1
          ? `You joined ${groupText}. Say hello — your microphone is on for this group call. You can add up to four specific people in total with Add to this call.`
          : `You answered ${otherNames[0] ?? "the other player"}'s call. Say hello — your microphone is on for this call. Add up to four specific people with Add to this call.` };
      }
      if (args.action === "decline") {
        mine.status = "declined";
        const remaining = parts.filter((x) => x.status === "accepted" || x.status === "ringing");
        await db.update(schema.phoneCalls)
          .set({
            participants: JSON.stringify(parts),
            ...(remaining.length <= 1 ? { status: "declined" as const, endedAt: new Date() } : {}),
          })
          .where(eq(schema.phoneCalls.id, call.id));
        ctx.invalidateQueries();
        return { narration: remaining.length > 1
          ? `You declined to join ${groupText}. The call goes on without you.`
          : `You declined ${otherNames[0] ?? "the other player"}'s call.` };
      }
      // Leave: group keeps going if at least two people remain.
      mine.status = "left";
      const remaining = parts.filter((x) => x.status === "accepted" || x.status === "ringing");
      const stillGoing = remaining.length >= 2 && remaining.some((x) => x.status === "accepted");
      await db.update(schema.phoneCalls)
        .set({
          participants: JSON.stringify(parts),
          ...(stillGoing ? {} : { status: "ended" as const, endedAt: new Date() }),
        })
        .where(eq(schema.phoneCalls.id, call.id));
      ctx.invalidateQueries();
      return { narration: stillGoing
        ? `You left ${groupText}. Everyone else is still on the call together.`
        : `Call with ${otherNames.join(", ") || "the other player"} ended.` };
    },
  }),

  addToCall: defineAction({
    description: "Adds one specific person to your current call (Selena, 2027-01-01): up to four added people on one call, their phone rings to join the group. Separate from open voice chat.",
    request: z.object({ deviceSecret, callId: z.number().int().positive(), toId: publicId }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      assertCanTalk(me);
      const [call] = await db.select().from(schema.phoneCalls).where(eq(schema.phoneCalls.id, args.callId)).limit(1);
      if (!call || (call.status !== "ringing" && call.status !== "accepted")) {
        throw new Error("That call is not going anymore — start a call first, then add people to it.");
      }
      const parts = participantsOf(call);
      const mine = parts.find((x) => x.id === me.publicId);
      if (!mine || mine.status !== "accepted") throw new Error("You have to be on the call to add someone to it.");
      if (parts.length >= 6) throw new Error("This call already has four added people — that is the most one group call can hold.");
      if (parts.some((x) => x.id === args.toId && (x.status === "accepted" || x.status === "ringing"))) {
        throw new Error("That person is already on this call.");
      }
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      assertTargetReachable(them);
      if (isMuted(them)) throw new Error(`${them.username} is muted by Phoenix, the Creator, and cannot take calls right now.`);
      if (await busyInCall(ctx, them.publicId, call.id)) {
        throw new Error(`${them.username} is already on another call — try adding them when they are free.`);
      }
      const existing = parts.find((x) => x.id === them.publicId);
      if (existing) { existing.status = "ringing"; existing.invitedAt = Date.now(); }
      else parts.push({ id: them.publicId, status: "ringing", invitedAt: Date.now() });
      await db.update(schema.phoneCalls).set({ participants: JSON.stringify(parts) }).where(eq(schema.phoneCalls.id, call.id));
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast group call",
        body: `${me.username} is adding you to a group call. Open Marina Coast to answer.`,
        tag: "marina-call",
      });
      ctx.invalidateQueries();
      const addedCount = parts.length - 2;
      return { narration: `Adding ${them.username} to this call — their phone is ringing to join the group. That is ${addedCount} of 4 added people. When they answer, everyone on the call hears each other.` };
    },
  }),

  postPublicChat: defineAction({
    description: "Posts a message to Public Chat, where every player is automatically in and can talk constantly. Notifications on/off is each player's own setting on their device.",
    request: z.object({ deviceSecret, body: z.string().trim().min(1).max(500), replyToId: z.number().int().positive().optional() }),
    response: z.object({ narration: z.string(), messageId: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      assertCanTalk(me);
      let reply: { replyToId: number | null; replyToUsername: string; replyToBody: string } =
        { replyToId: null, replyToUsername: "", replyToBody: "" };
      if (args.replyToId) {
        const [orig] = await db.select().from(schema.publicChatMessages)
          .where(eq(schema.publicChatMessages.id, args.replyToId)).limit(1);
        if (orig) {
          reply = { replyToId: orig.id, replyToUsername: orig.username, replyToBody: snippet(orig.body) };
        }
      }
      const [row] = await db
        .insert(schema.publicChatMessages)
        .values({ fromPublicId: me.publicId, username: me.username, body: args.body, ...reply })
        .returning({ id: schema.publicChatMessages.id });
      ctx.invalidateQueries();
      return { narration: `Public Chat, you said: ${args.body}`, messageId: row?.id ?? 0 };
    },
  }),

  postSignal: defineAction({
    description: "Passes one voice-connection signal (offer, answer, or network candidate) to another player's phone so their voices can connect.",
    request: z.object({
      deviceSecret,
      room: z.string().trim().min(1).max(64),
      toId: publicId,
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().min(1).max(20000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      assertCanTalk(me);
      if (isMuted(them) || isKicked(them)) {
        throw new Error("Voice chat is not open with that player right now.");
      }
      // A voice signal is only ever passed when the connection is
      // one both players agreed to: an accepted phone call between
      // exactly these two, or open voice chat where BOTH have their
      // microphone on and each one's Everyone/Friends only setting
      // allows the other. Nobody can reach another player's
      // microphone without that.
      if (args.room === "voice") {
        const friends = await areFriends(ctx, me.publicId, them.publicId);
        const iAllowThem = me.audience === "everyone" || friends;
        const theyAllowMe = them.audience === "everyone" || friends;
        if (me.micOn !== 1 || them.micOn !== 1 || !iAllowThem || !theyAllowMe) {
          throw new Error("Voice chat is not open between you two — both microphones must be on, and Everyone/Friends only must allow each other.");
        }
      } else if (args.room.startsWith("call:")) {
        const callId = Number(args.room.slice("call:".length));
        const [call] = Number.isInteger(callId)
          ? await db.select().from(schema.phoneCalls).where(eq(schema.phoneCalls.id, callId)).limit(1)
          : [];
        const parts = call ? participantsOf(call) : [];
        const bothAccepted = parts.some((x) => x.id === me.publicId && x.status === "accepted")
          && parts.some((x) => x.id === them.publicId && x.status === "accepted");
        if (!call || call.status !== "accepted" || !bothAccepted) {
          throw new Error("That call is not an accepted call with both of you on it.");
        }
      } else {
        throw new Error("Unknown voice room.");
      }
      await db.insert(schema.callSignals).values({
        room: args.room, fromPublicId: me.publicId, toPublicId: args.toId,
        kind: args.kind, payload: args.payload,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  reportMessage: defineAction({
    description: "Reports one Public Chat message or text to Phoenix, the Creator, from the message's Report action.",
    request: z.object({
      deviceSecret,
      kind: z.enum(["public", "text"]),
      messageId: z.number().int().positive(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      let reportedPublicId = "";
      let reportedUsername = "";
      let body = "";
      if (args.kind === "public") {
        const [m] = await db.select().from(schema.publicChatMessages)
          .where(eq(schema.publicChatMessages.id, args.messageId)).limit(1);
        if (!m) throw new Error("That message is not in Public Chat anymore.");
        reportedPublicId = m.fromPublicId; reportedUsername = m.username; body = m.body;
      } else {
        const [m] = await db.select().from(schema.textMessages)
          .where(eq(schema.textMessages.id, args.messageId)).limit(1);
        if (!m || (m.fromPublicId !== me.publicId && m.toPublicId !== me.publicId)) {
          throw new Error("That text is not in your conversation anymore.");
        }
        reportedPublicId = m.fromPublicId;
        const [them] = await db.select().from(schema.phoneProfiles)
          .where(eq(schema.phoneProfiles.publicId, m.fromPublicId)).limit(1);
        reportedUsername = them?.username ?? "another player";
        body = m.body;
      }
      if (reportedPublicId === me.publicId) throw new Error("That is your own message.");
      const [dupe] = await db.select().from(schema.messageReports).where(and(
        eq(schema.messageReports.reporterPublicId, me.publicId),
        eq(schema.messageReports.kind, args.kind),
        eq(schema.messageReports.messageId, args.messageId),
      )).limit(1);
      if (dupe) return { narration: `You already reported that message from ${reportedUsername}. Phoenix, the Creator, has it.` };
      await db.insert(schema.messageReports).values({
        reporterPublicId: me.publicId, reporterUsername: me.username,
        kind: args.kind, messageId: args.messageId,
        reportedPublicId, reportedUsername, body: snippet(body),
      });
      ctx.invalidateQueries();
      return { narration: `Reported. Phoenix, the Creator, will see that message from ${reportedUsername}: ${snippet(body)}` };
    },
  }),

  moderatePlayer: defineAction({
    description:
      "Creator-only moderation (Phoenix): mute a player (microphone forced off, no Public Chat, texts, or calls), unmute them, kick them off the social server, or let them back in. Nobody else can call this, and the Creator cannot be muted or kicked.",
    request: z.object({
      deviceSecret,
      toId: publicId,
      action: z.enum(["mute", "unmute", "kick", "unkick"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const me = await requireProfile(ctx, args.deviceSecret);
      if (!isCreatorName(me.usernameLower)) {
        throw new Error("Only Phoenix, the Creator, can mute or kick players.");
      }
      if (args.toId === me.publicId) throw new Error("That is you, Phoenix — you cannot mute or kick yourself.");
      const [them] = await db.select().from(schema.phoneProfiles).where(eq(schema.phoneProfiles.publicId, args.toId)).limit(1);
      if (!them) throw new Error("That player is not in Marina Coast anymore.");
      if (isCreatorName(them.usernameLower)) {
        throw new Error("The Creator cannot be muted or kicked.");
      }
      const silencing = args.action === "mute" || args.action === "kick";
      await db
        .update(schema.phoneProfiles)
        .set({
          ...(args.action === "mute" ? { muted: 1 } : {}),
          ...(args.action === "unmute" ? { muted: 0 } : {}),
          ...(args.action === "kick" ? { kicked: 1 } : {}),
          ...(args.action === "unkick" ? { kicked: 0 } : {}),
          ...(silencing ? { micOn: 0 } : {}),
        })
        .where(eq(schema.phoneProfiles.publicId, them.publicId));
      if (silencing) {
        // End any live/ringing call they are in, right now.
        const calls = await db
          .select()
          .from(schema.phoneCalls)
          .where(
            and(
              or(eq(schema.phoneCalls.callerPublicId, them.publicId), eq(schema.phoneCalls.calleePublicId, them.publicId)),
              or(eq(schema.phoneCalls.status, "ringing"), eq(schema.phoneCalls.status, "accepted")),
            ),
          );
        for (const call of calls) {
          await db
            .update(schema.phoneCalls)
            .set({ status: "ended", endedAt: new Date() })
            .where(eq(schema.phoneCalls.id, call.id));
        }
      }
      ctx.invalidateQueries();
      const narration =
        args.action === "mute"
          ? `${them.username} is muted. Their microphone is turned off, and they cannot post in Public Chat, send texts, or call until you unmute them.`
          : args.action === "unmute"
            ? `${them.username} is unmuted. They can talk, chat, text, and call again.`
            : args.action === "kick"
              ? `${them.username} is kicked off the Marina Coast server. Their microphone is off, any call ended, and they cannot chat, text, call, or use voice chat. Their town save is safe, and you can let them back in any time.`
              : `${them.username} is let back in. They can chat, text, call, and use voice chat again.`;
      return { narration };
    },
  }),
};
