// Apartments directory, door visits, invites, together activities,
// nearby players, gifts, and real phone notifications (Selena,
// 2026-12-29). These run against the ONE shared database, like
// Friends/Phone/Public Chat, so every player sees every other
// player; each player's own town save stays separate and private.
//
// The directory lives UNDER Harbor Complex — apartment complex, so
// it never reads as a second confusing complex: Apartment 1, with
// the username underneath. Tap a home and a popup offers Knock or
// Ring the doorbell; the resident gets a notification and answers
// Open door or Not now. Only Phoenix, Creator, can go inside any
// apartment or house. Invite sits at the top of the directory:
// accepting tells the guest exactly where to come, basket and all,
// and then they are together — amenities, the beach, eating
// together, or going places together, anywhere in town.

import { defineAction, z, type Ctx } from "./sdk-shim";
import { and, asc, desc, eq, gt } from "drizzle-orm";
import * as schema from "./schema";
import { sendPushTo, vapidPublicKey } from "./push";

const CREATOR_USERNAME = (process.env.CREATOR_USERNAME ?? "Phoenix").trim().toLowerCase();
const isCreatorName = (usernameLower: string | undefined) =>
  CREATOR_USERNAME !== "" && usernameLower === CREATOR_USERNAME;

type Profile = typeof schema.phoneProfiles.$inferSelect;

const deviceSecret = z.string().trim().min(16).max(128);
const publicId = z.string().trim().min(8).max(128);
const giftItem = z.object({
  name: z.string().trim().min(1).max(120),
  type: z.string().trim().max(60),
  category: z.enum([
    "top", "bottom", "dress", "shoes", "outerwear", "accessory",
    "instrument", "food", "book", "furniture", "phone", "car", "toy",
    "supply", "other", "service",
  ]),
  color: z.string().trim().max(80),
  priceCents: z.number().int().min(0).max(1000000),
});

async function requireProfile(ctx: Ctx, secret: string): Promise<Profile> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.phoneProfiles)
    .where(eq(schema.phoneProfiles.deviceSecret, secret))
    .limit(1);
  if (!row) throw new Error("Your phone is still setting up — give it a second and try again.");
  if (row.kicked === 1) {
    throw new Error("You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe.");
  }
  return row;
}

async function profileById(ctx: Ctx, id: string): Promise<Profile> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.phoneProfiles)
    .where(eq(schema.phoneProfiles.publicId, id))
    .limit(1);
  if (!row) throw new Error("That player is not in Marina Coast right now.");
  if (row.kicked === 1) throw new Error(`${row.username} was kicked off the Marina Coast server and cannot be reached right now.`);
  return row;
}

/** Plain label for a player's home, always with its resident
 *  reachable beside it: "Apartment 3 at Harbor Complex — basic,
 *  floor 1, 1 bedroom" or "House 19 in Marina Bay — 4-bedroom
 *  beach house". Never "Apartment ?" and never a bare unlabeled
 *  "Apartment at Harbor Complex" (Selena, 2026-12-29). */
export function homeLabelOf(p: Profile): string {
  if (p.homeKind === "house" && p.houseNumber) {
    return `House ${p.houseNumber} in Marina Bay — ${p.houseBedrooms || 1}-bedroom beach house`;
  }
  if (p.homeKind === "house") return `${p.username}'s beach house in Marina Bay`;
  const kind = `${p.apartmentTier || "basic"}, floor ${p.apartmentFloor || 1}, ${p.apartmentBedrooms || 1} bedroom${(p.apartmentBedrooms || 1) === 1 ? "" : "s"}`;
  return p.apartmentNumber
    ? `Apartment ${p.apartmentNumber} at Harbor Complex — ${kind}`
    : `${p.username}'s apartment at Harbor Complex — ${kind}`;
}

/** Every home labeled correctly: gives every player a unique
 *  Harbor Complex apartment number. Missing numbers (registered
 *  before the directory, or never synced) and duplicates (the old
 *  floor+bedrooms unit doubled up) are repaired here — oldest
 *  player keeps their number — and the repair is saved. Writes
 *  only when a number actually changes, so polls stay quota-safe. */
export async function repairApartmentNumbers(ctx: Ctx, profiles: Profile[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const ordered = [...profiles].sort((a, b) =>
    a.createdAt.getTime() - b.createdAt.getTime() || a.usernameLower.localeCompare(b.usernameLower));
  // Only apartment residents hold apartment numbers, so the
  // directory has no gaps where a house resident sits.
  let nextNumber = ordered.reduce((max, row) =>
    row.homeKind === "house" ? max : Math.max(max, row.apartmentNumber ?? 0), 0) + 1;
  const taken = new Set<number>();
  for (const profile of ordered) {
    if (profile.homeKind === "house") {
      if (profile.apartmentNumber !== null) {
        profile.apartmentNumber = null;
        await db.update(schema.phoneProfiles)
          .set({ apartmentNumber: null })
          .where(eq(schema.phoneProfiles.publicId, profile.publicId));
      }
      continue;
    }
    // Never synced a home yet: don't consume a number (they may
    // live in a house); syncMyHome assigns one when they arrive.
    // Until then their label still names them as the resident.
    if (!profile.homeLabel) continue;
    if (!profile.apartmentNumber || taken.has(profile.apartmentNumber)) {
      profile.apartmentNumber = nextNumber;
      nextNumber += 1;
      await db.update(schema.phoneProfiles)
        .set({ apartmentNumber: profile.apartmentNumber })
        .where(eq(schema.phoneProfiles.publicId, profile.publicId));
    }
    taken.add(profile.apartmentNumber);
  }
}

async function allProfilesLabeled(ctx: Ctx): Promise<Profile[]> {
  const db = ctx.db<typeof schema>();
  const profiles = await db.select().from(schema.phoneProfiles)
    .orderBy(asc(schema.phoneProfiles.createdAt), asc(schema.phoneProfiles.usernameLower));
  await repairApartmentNumbers(ctx, profiles);
  return profiles;
}

const homeOf = (p: Profile, meId = "") => ({
  id: p.publicId,
  username: p.username,
  isCreator: isCreatorName(p.usernameLower),
  isMe: p.publicId === meId,
  homeKind: p.homeKind === "house" ? "house" : "apartment",
  homeLabel: homeLabelOf(p),
  apartmentNumber: p.apartmentNumber,
  houseNumber: p.homeKind === "house" ? p.houseNumber : null,
  homeDetail:
    p.homeDetail ||
    "A Harbor Complex apartment — living room, bedroom, talking mirror, materials closet, bathroom, aquarium, patio door, and kitchen, in that order.",
  online: Date.now() - p.lastSeenAt.getTime() < 5 * 60 * 1000,
});

const homeShape = z.object({
  id: z.string(),
  username: z.string(),
  isCreator: z.boolean(),
  isMe: z.boolean(),
  homeKind: z.string(),
  homeLabel: z.string(),
  apartmentNumber: z.number().nullable(),
  houseNumber: z.number().nullable(),
  homeDetail: z.string(),
  online: z.boolean(),
});

export const socialActions = {
  syncMyHome: defineAction({
    description:
      "Tells the Apartments tab what kind of home this player lives in — a Harbor Complex apartment (basic or luxury, floor, bedrooms) or a Marina Bay house by number — so other players can see who lives where.",
    request: z.object({
      deviceSecret,
      homeKind: z.enum(["apartment", "house"]),
      homeLabel: z.string().trim().min(1).max(160),
      homeDetail: z.string().trim().max(600),
      houseNumber: z.number().int().min(1).max(40).nullable().optional(),
      houseBedrooms: z.number().int().min(0).max(10).optional(),
      apartmentTier: z.enum(["basic", "luxury"]).optional(),
      apartmentBedrooms: z.number().int().min(1).max(10).optional(),
      apartmentFloor: z.number().int().min(1).max(20).optional(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const profiles = await allProfilesLabeled(ctx);
      const me = profiles.find((p) => p.deviceSecret === args.deviceSecret);
      if (!me) throw new Error("Your phone is still setting up — give it a second and try again.");
      if (me.kicked === 1) {
        throw new Error("You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe.");
      }
      // Older clients only sent a label: recover the house number
      // from it. Apartment numbers are never taken from the old
      // label — those doubled up; the repaired unique number wins.
      const labelHouse = /House (\d+) in Marina Bay/.exec(args.homeLabel);
      const next: Profile = {
        ...me,
        homeKind: args.homeKind,
        houseNumber: args.homeKind === "house"
          ? args.houseNumber ?? (labelHouse ? Number(labelHouse[1]) : me.houseNumber)
          : me.houseNumber,
        houseBedrooms: args.houseBedrooms ?? me.houseBedrooms,
        apartmentTier: args.apartmentTier ?? me.apartmentTier,
        apartmentBedrooms: args.apartmentBedrooms ?? me.apartmentBedrooms,
        apartmentFloor: args.apartmentFloor ?? me.apartmentFloor,
        homeDetail: args.homeDetail,
      };
      if (next.homeKind !== "house" && !next.apartmentNumber) {
        next.apartmentNumber = profiles.reduce((max, row) =>
          row.homeKind === "house" ? max : Math.max(max, row.apartmentNumber ?? 0), 0) + 1;
      }
      if (next.homeKind === "house") next.apartmentNumber = null;
      next.homeLabel = homeLabelOf(next);
      // Write only on change: polls must never burn database quota.
      if (
        me.homeKind !== next.homeKind || me.homeLabel !== next.homeLabel ||
        me.homeDetail !== next.homeDetail || me.houseNumber !== next.houseNumber ||
        me.houseBedrooms !== next.houseBedrooms || me.apartmentTier !== next.apartmentTier ||
        me.apartmentBedrooms !== next.apartmentBedrooms || me.apartmentFloor !== next.apartmentFloor ||
        me.apartmentNumber !== next.apartmentNumber
      ) {
        const db = ctx.db<typeof schema>();
        await db.update(schema.phoneProfiles).set({
          homeKind: next.homeKind, homeLabel: next.homeLabel, homeDetail: next.homeDetail,
          houseNumber: next.houseNumber, houseBedrooms: next.houseBedrooms,
          apartmentTier: next.apartmentTier, apartmentBedrooms: next.apartmentBedrooms,
          apartmentFloor: next.apartmentFloor, apartmentNumber: next.apartmentNumber,
        }).where(eq(schema.phoneProfiles.publicId, me.publicId));
      }
      return { ok: true as const };
    },
  }),

  listHomes: defineAction({
    description:
      "Lists every player and where they live for the Apartments tab: who is in which Harbor Complex apartment (basic or luxury, floor, bedrooms) and who is in a Marina Bay house, so players can knock or ring the doorbell.",
    request: z.object({ deviceSecret }),
    response: z.object({
      me: homeShape,
      homes: z.array(homeShape),
      togetherWith: z.string(),
      togetherName: z.string(),
    }),
    async handler(ctx, args) {
      const profiles = await allProfilesLabeled(ctx);
      const me = profiles.find((p) => p.deviceSecret === args.deviceSecret);
      if (!me) throw new Error("Your phone is still setting up — give it a second and try again.");
      if (me.kicked === 1) {
        throw new Error("You were kicked off the Marina Coast server by Phoenix, the Creator, for breaking the rules. Your town save is safe.");
      }
      // Every house and apartment, labeled with who lives in it —
      // including your own home, marked as you.
      const homes = profiles
        .filter((p) => p.kicked !== 1)
        .map((p) => homeOf(p, me.publicId))
        .sort((a, b) => {
          if (a.homeKind !== b.homeKind) return a.homeKind === "apartment" ? -1 : 1;
          if (a.homeKind === "apartment") return (a.apartmentNumber ?? 9999) - (b.apartmentNumber ?? 9999);
          return (a.houseNumber ?? 9999) - (b.houseNumber ?? 9999);
        });
      return {
        me: homeOf(me, me.publicId),
        homes,
        togetherWith: me.togetherWith,
        togetherName: me.togetherName,
      };
    },
  }),

  knockOnDoor: defineAction({
    description:
      "Knocks on another player's front door or rings their doorbell from the Apartments tab — they hear about it right away on their phone. Only Phoenix, Creator, can go inside any apartment or house.",
    request: z.object({
      deviceSecret,
      toId: publicId,
      kind: z.enum(["knock", "doorbell"]),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const them = await profileById(ctx, args.toId);
      if (them.publicId === me.publicId) throw new Error("That is your own front door.");
      const db = ctx.db<typeof schema>();
      await db.insert(schema.doorVisits).values({
        fromPublicId: me.publicId,
        fromUsername: me.username,
        toPublicId: them.publicId,
        kind: args.kind,
      });
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast",
        body:
          args.kind === "doorbell"
            ? `${me.username} rang your doorbell.`
            : `${me.username} is knocking on your front door.`,
        tag: "marina-door",
      });
      const where = homeOf(them).homeLabel;
      return {
        narration:
          args.kind === "doorbell"
            ? `You ring the doorbell at ${where}, where ${them.username} lives — ding dong. ${them.username} gets a notification right away and can open the door or say not now.`
            : `You knock on the front door at ${where}, where ${them.username} lives — knock, knock, knock. ${them.username} gets a notification right away and can open the door or say not now.`,
      };
    },
  }),

  inviteToHome: defineAction({
    description:
      "Invites another player over to your home from the top of the Harbor Complex directory. They get an Accept / Not now notification, and accepting tells them exactly where to come.",
    request: z.object({ deviceSecret, toId: publicId }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const them = await profileById(ctx, args.toId);
      if (them.publicId === me.publicId) throw new Error("You are already home.");
      const db = ctx.db<typeof schema>();
      await db.insert(schema.doorVisits).values({
        fromPublicId: me.publicId,
        fromUsername: me.username,
        toPublicId: them.publicId,
        kind: "invite",
      });
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast",
        body: `${me.username} invited you over.`,
        tag: "marina-invite",
      });
      return {
        narration: `You invite ${them.username} over to ${homeOf(me).homeLabel}. They get an Accept or Not now notification right away. If they accept, the game tells them exactly where you are, and they can bring a basket of goodies with them.`,
      };
    },
  }),

  listDoorVisits: defineAction({
    description:
      "Door notifications for this player: knocks, doorbell rings, and invitations waiting for Open or Not now, plus who they are together with right now.",
    request: z.object({ deviceSecret }),
    response: z.object({
      pending: z.array(
        z.object({
          id: z.number(),
          fromId: z.string(),
          fromUsername: z.string(),
          kind: z.string(),
          homeLabel: z.string(),
        }),
      ),
      togetherWith: z.string(),
      togetherName: z.string(),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.doorVisits)
        .where(
          and(
            eq(schema.doorVisits.toPublicId, me.publicId),
            eq(schema.doorVisits.status, "pending"),
            gt(schema.doorVisits.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
          ),
        )
        .orderBy(desc(schema.doorVisits.id));
      const pending = [];
      for (const row of rows) {
        let homeLabel = "";
        if (row.kind === "invite") {
          const [host] = await db
            .select()
            .from(schema.phoneProfiles)
            .where(eq(schema.phoneProfiles.publicId, row.fromPublicId))
            .limit(1);
          if (host) homeLabel = homeOf(host).homeLabel;
        }
        pending.push({
          id: row.id,
          fromId: row.fromPublicId,
          fromUsername: row.fromUsername,
          kind: row.kind,
          homeLabel,
        });
      }
      return {
        pending,
        togetherWith: me.togetherWith,
        togetherName: me.togetherName,
      };
    },
  }),

  respondDoorVisit: defineAction({
    description:
      "Answers a knock, doorbell, or invitation: Open door / Accept lets the visitor in (or tells the guest where to come, basket and all); Not now declines politely.",
    request: z.object({
      deviceSecret,
      visitId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({ narration: z.string(), togetherName: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const [visit] = await db
        .select()
        .from(schema.doorVisits)
        .where(eq(schema.doorVisits.id, args.visitId))
        .limit(1);
      if (!visit || visit.toPublicId !== me.publicId || visit.status !== "pending") {
        throw new Error("That door notification is not waiting anymore.");
      }
      const them = await profileById(ctx, visit.fromPublicId);
      await db
        .update(schema.doorVisits)
        .set({ status: args.accept ? "opened" : "declined", respondedAt: new Date() })
        .where(eq(schema.doorVisits.id, visit.id));
      if (!args.accept) {
        return {
          narration:
            visit.kind === "invite"
              ? `You tell ${them.username} not now, kindly. Maybe another day.`
              : `You call through the door to ${them.username}: not now, kindly. Maybe another day.`,
          togetherName: me.togetherName,
        };
      }
      // Together now, both ways, until either of them heads off.
      await db
        .update(schema.phoneProfiles)
        .set({ togetherWith: them.publicId, togetherName: them.username })
        .where(eq(schema.phoneProfiles.publicId, me.publicId));
      await db
        .update(schema.phoneProfiles)
        .set({ togetherWith: me.publicId, togetherName: me.username })
        .where(eq(schema.phoneProfiles.publicId, them.publicId));
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast",
        body:
          visit.kind === "invite"
            ? `${me.username} accepted your invitation.`
            : `${me.username} opened the door for you.`,
        tag: "marina-door",
      });
      if (visit.kind === "invite") {
        const where = homeOf(them);
        return {
          narration: `You accept ${them.username}'s invitation. ${them.username} is at ${where.homeLabel}. Bring a basket with you if you like — grab a gift basket from your supplies closet and put goodies in it — then head over. When you arrive you can explore their place: ${where.homeDetail} You and ${them.username} are together now: walk to the amenities, walk the beach, eat together, or go places together from the Apartments tab.`,
          togetherName: them.username,
        };
      }
      return {
        narration: `You open the door for ${them.username} and welcome them in. They can explore your place and hear how it looks, decorations and all. You and ${them.username} are together now: walk to the Harbor Complex amenities together, walk the beach together, eat together from a gift basket, or go places together — anywhere in town, from the Apartments tab.`,
        togetherName: them.username,
      };
    },
  }),

  togetherActivity: defineAction({
    description:
      "Does something together with the player you are visiting or hosting: walk to the Harbor Complex amenities together, walk the beach together, eat together from a gift basket, go places together, or head off on your own. The other player hears about it right away.",
    request: z.object({
      deviceSecret,
      activity: z.enum(["amenities", "beach", "eat", "places", "apart"]),
      placeLabel: z.string().trim().max(120).optional(),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      if (args.activity === "apart") {
        const name = me.togetherName;
        await db
          .update(schema.phoneProfiles)
          .set({ togetherWith: "", togetherName: "" })
          .where(eq(schema.phoneProfiles.publicId, me.publicId));
        if (me.togetherWith) {
          await db
            .update(schema.phoneProfiles)
            .set({ togetherWith: "", togetherName: "" })
            .where(eq(schema.phoneProfiles.publicId, me.togetherWith));
        }
        return {
          narration: name
            ? `You and ${name} say goodbye for now and head off on your own. Invite them again any time from the top of the Apartments tab.`
            : "You are on your own right now. Invite someone from the top of the Apartments tab.",
        };
      }
      if (!me.togetherWith) {
        throw new Error("You are not together with anyone right now. Knock on a door or invite someone from the Apartments tab first.");
      }
      const them = await profileById(ctx, me.togetherWith);
      const lines: Record<string, string> = {
        amenities: `You and ${them.username} walk down to the Harbor Complex amenities together — pool, hot tub, sauna, and gym on the first floor — chatting the whole way.`,
        beach: `You and ${them.username} walk the beach at Harbor Bay together, waves rolling in, collecting shells and talking as you go.`,
        eat: `You and ${them.username} sit down together and eat from the gift basket, sharing every good thing in it.`,
        places: `You and ${them.username} head out together to ${args.placeLabel || "places around town"} — together anywhere, not just the beach.`,
      };
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast",
        body: `${me.username}: ${lines[args.activity]}`,
        tag: "marina-together",
      });
      return { narration: `${lines[args.activity]} ${them.username} hears about it right away.` };
    },
  }),

  syncMyArea: defineAction({
    description:
      "Tells the game which area this player is in right now (bakery, café, beach, street, a shop), so players in the same area hear a chime and an announcement that someone is nearby.",
    request: z.object({
      deviceSecret,
      area: z.string().trim().max(60),
      areaLabel: z.string().trim().max(120),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const stale =
        !me.areaAt || Date.now() - me.areaAt.getTime() > 60 * 1000;
      if (me.area !== args.area || me.areaLabel !== args.areaLabel || stale) {
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.phoneProfiles)
          .set({ area: args.area, areaLabel: args.areaLabel, areaAt: new Date() })
          .where(eq(schema.phoneProfiles.publicId, me.publicId));
      }
      return { ok: true as const };
    },
  }),

  listNearby: defineAction({
    description:
      "Lists other players who are in the same area as this player right now, for the same-area chime and nearby announcement.",
    request: z.object({ deviceSecret }),
    response: z.object({
      areaLabel: z.string(),
      nearby: z.array(z.object({ id: z.string(), username: z.string(), isCreator: z.boolean() })),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      if (!me.area) return { areaLabel: "", nearby: [] };
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.phoneProfiles)
        .where(eq(schema.phoneProfiles.area, me.area));
      const fresh = Date.now() - 3 * 60 * 1000;
      return {
        areaLabel: me.areaLabel,
        nearby: rows
          .filter(
            (p) =>
              p.publicId !== me.publicId &&
              p.kicked !== 1 &&
              p.areaAt !== null &&
              p.areaAt.getTime() > fresh,
          )
          .map((p) => ({
            id: p.publicId,
            username: p.username,
            isCreator: isCreatorName(p.usernameLower),
          })),
      };
    },
  }),

  // Kids playing together (Selena, 2026-12-30): a parent syncs where
  // their children are (park/beach/home/store) into the shared
  // database, so other parents' children really can meet and play
  // together there, and both parents can be told who is with whom.
  // Only child first name, age, and place are shared — nothing else.
  syncChildPresence: defineAction({
    description: "Shares where your children are right now (park, beach, home, a store) so other players' children can play together with them there, and both parents are told who is with whom.",
    request: z.object({
      deviceSecret,
      kids: z.array(z.object({
        name: z.string().trim().min(1).max(30),
        age: z.number().int().min(0).max(17),
        place: z.string().trim().min(1).max(40),
        placeLabel: z.string().trim().min(1).max(80),
      })).max(12),
    }),
    response: z.object({
      others: z.array(z.object({
        childName: z.string(), age: z.number(), parentUsername: z.string(),
        place: z.string(), placeLabel: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const stamped = args.kids.map((k) => ({ ...k, at: Date.now() }));
      await db.update(schema.phoneProfiles)
        .set({ childPresence: JSON.stringify(stamped) })
        .where(eq(schema.phoneProfiles.publicId, me.publicId));
      const rows = await db.select().from(schema.phoneProfiles);
      const fresh = Date.now() - 30 * 60 * 1000;
      const others: { childName: string; age: number; parentUsername: string; place: string; placeLabel: string }[] = [];
      for (const row of rows) {
        if (row.publicId === me.publicId || row.kicked === 1) continue;
        try {
          const list = JSON.parse(row.childPresence || "[]") as { name: string; age: number; place: string; placeLabel: string; at: number }[];
          for (const k of list) {
            if (k.at > fresh) others.push({ childName: k.name, age: k.age, parentUsername: row.username, place: k.place, placeLabel: k.placeLabel });
          }
        } catch { /* ignore a malformed presence row */ }
      }
      return { others };
    },
  }),

  listChildPresence: defineAction({
    description: "Lists other players' children who are out playing right now (park, beach, stores), with each child's name, age, parent username, and place — for Find my child and playing together.",
    request: z.object({ deviceSecret }),
    response: z.object({
      others: z.array(z.object({
        childName: z.string(), age: z.number(), parentUsername: z.string(),
        place: z.string(), placeLabel: z.string(),
      })),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.phoneProfiles);
      const fresh = Date.now() - 30 * 60 * 1000;
      const others: { childName: string; age: number; parentUsername: string; place: string; placeLabel: string }[] = [];
      for (const row of rows) {
        if (row.publicId === me.publicId || row.kicked === 1) continue;
        try {
          const list = JSON.parse(row.childPresence || "[]") as { name: string; age: number; place: string; placeLabel: string; at: number }[];
          for (const k of list) {
            if (k.at > fresh) others.push({ childName: k.name, age: k.age, parentUsername: row.username, place: k.place, placeLabel: k.placeLabel });
          }
        } catch { /* ignore */ }
      }
      return { others };
    },
  }),

  sendGift: defineAction({
    description:
      "Sends a gift to another player you pick: a basket of goodies, a random basket, chocolate and a teddy bear, a decorative mug, another cute combo, your own customized gift basket, or a basket filled in any store. It goes into their mailbox by their front door — You have mail, Check mailbox, Collect gift.",
    request: z.object({
      deviceSecret,
      toId: publicId,
      title: z.string().trim().min(1).max(120),
      contents: z.array(giftItem).min(1).max(24),
    }),
    response: z.object({ narration: z.string(), giftId: z.number() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const them = await profileById(ctx, args.toId);
      if (them.publicId === me.publicId) throw new Error("Pick a different player — a gift basket cannot be sent to yourself.");
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .insert(schema.playerGifts)
        .values({
          fromPublicId: me.publicId,
          fromUsername: me.username,
          toPublicId: them.publicId,
          title: args.title,
          contents: JSON.stringify(args.contents),
        })
        .returning({ id: schema.playerGifts.id });
      await sendPushTo(ctx, them.publicId, {
        title: "Marina Coast",
        body: `You have mail! ${me.username} sent you a gift — check your mailbox by your front door.`,
        tag: "marina-gift",
      });
      return {
        narration: `Your ${args.title} is on its way to ${them.username} at ${homeOf(them).homeLabel}, where ${them.username} lives. It goes right into their mailbox by their front door — they will hear You have mail, tap Check mailbox, and Collect gift to bring everything inside.`,
        giftId: row!.id,
      };
    },
  }),

  listGifts: defineAction({
    description: "Mail waiting in this player's mailbox by their front door: gifts other players sent, with who sent each one and what is inside.",
    request: z.object({ deviceSecret }),
    response: z.object({
      waiting: z.array(
        z.object({
          id: z.number(),
          fromUsername: z.string(),
          title: z.string(),
          itemNames: z.array(z.string()),
        }),
      ),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.playerGifts)
        .where(
          and(
            eq(schema.playerGifts.toPublicId, me.publicId),
            eq(schema.playerGifts.status, "waiting"),
          ),
        )
        .orderBy(desc(schema.playerGifts.id));
      return {
        waiting: rows.map((r) => ({
          id: r.id,
          fromUsername: r.fromUsername,
          title: r.title,
          itemNames: (JSON.parse(r.contents) as { name: string }[]).map((i) => i.name),
        })),
      };
    },
  }),

  collectGift: defineAction({
    description:
      "Collects a gift from your mailbox by your front door and puts everything inside it in your supplies closet.",
    request: z.object({ deviceSecret, giftId: z.number().int().positive() }),
    response: z.object({
      narration: z.string(),
      title: z.string(),
      contents: z.array(giftItem),
    }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const [gift] = await db
        .select()
        .from(schema.playerGifts)
        .where(eq(schema.playerGifts.id, args.giftId))
        .limit(1);
      if (!gift || gift.toPublicId !== me.publicId || gift.status !== "waiting") {
        throw new Error("That gift is not in your mailbox anymore.");
      }
      await db
        .update(schema.playerGifts)
        .set({ status: "collected", collectedAt: new Date() })
        .where(eq(schema.playerGifts.id, gift.id));
      const contents = JSON.parse(gift.contents) as z.infer<typeof giftItem>[];
      return {
        narration: `You open your mailbox by your front door and collect the ${gift.title} from ${gift.fromUsername}. Inside: ${contents.map((i) => i.name).join(", ")}. Everything goes into your supplies closet.`,
        title: gift.title,
        contents,
      };
    },
  }),

  getPushKey: defineAction({
    description:
      "Returns the key this phone needs to turn on real phone notifications for Marina Coast texts and calls.",
    request: z.object({ deviceSecret }),
    response: z.object({ publicKey: z.string() }),
    async handler(ctx, args) {
      await requireProfile(ctx, args.deviceSecret);
      return { publicKey: await vapidPublicKey(ctx) };
    },
  }),

  registerPush: defineAction({
    description:
      "Turns on real phone notifications for this player: texts, calls, knocks, invites, and gifts buzz their actual phone. The phone picks the sound; a web game cannot choose a custom ringtone.",
    request: z.object({
      deviceSecret,
      endpoint: z.string().trim().min(10).max(1000),
      p256dh: z.string().trim().min(10).max(300),
      auth: z.string().trim().min(5).max(100),
    }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.pushSubscriptions)
        .values({
          endpoint: args.endpoint,
          publicId: me.publicId,
          p256dh: args.p256dh,
          auth: args.auth,
        })
        .onConflictDoUpdate({
          target: schema.pushSubscriptions.endpoint,
          set: { publicId: me.publicId, p256dh: args.p256dh, auth: args.auth },
        });
      await sendPushTo(ctx, me.publicId, {
        title: "Marina Coast",
        body: "Real phone notifications are on. Texts and calls will buzz this phone.",
        tag: "marina-welcome",
      });
      return {
        narration:
          "Real phone notifications are on for this phone. When someone texts you, calls you, knocks on your door, invites you over, or sends you a gift in Marina Coast, this phone will buzz — even with the game closed. Your phone picks the sound itself.",
      };
    },
  }),

  listPublicTank: defineAction({
    description: "Lists every creature in the public tank on the Map — shared by everyone. Anyone can take one out to cook.",
    request: z.object({ deviceSecret }),
    response: z.object({ creatures: z.array(z.object({ id: z.number(), species: z.string(), label: z.string(), rarity: z.string(), size: z.string(), sellPriceCents: z.number(), canCook: z.boolean(), fromUsername: z.string() })) }),
    async handler(ctx, args) {
      await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const rows = await db.select().from(schema.publicTank).orderBy(asc(schema.publicTank.id));
      return { creatures: rows.map((r) => ({ id: r.id, species: r.species, label: r.label, rarity: r.rarity, size: r.size, sellPriceCents: r.sellPriceCents, canCook: r.canCook === 1, fromUsername: r.fromUsername })) };
    },
  }),
  addPublicTank: defineAction({
    description: "Puts one of your sea catches into the public tank on the Map for everyone to share.",
    request: z.object({ deviceSecret, species: z.string().trim().min(1).max(60), label: z.string().trim().min(1).max(120), rarity: z.string().trim().max(30), size: z.string().trim().max(30), sellPriceCents: z.number().int().min(0).max(1000000), canCook: z.boolean() }),
    response: z.object({ narration: z.string() }),
    async handler(ctx, args) {
      const me = await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.publicTank).values({ species: args.species, label: args.label, rarity: args.rarity, size: args.size, sellPriceCents: args.sellPriceCents, canCook: args.canCook ? 1 : 0, fromUsername: me.username });
      return { narration: `You put the ${args.label} in the public tank. It is swimming there for everyone now — anyone can take it out to cook, and you can take other creatures people shared.` };
    },
  }),
  takePublicTank: defineAction({
    description: "Takes one creature out of the public tank to cook at home.",
    request: z.object({ deviceSecret, id: z.number().int().positive() }),
    response: z.object({ species: z.string(), label: z.string(), rarity: z.string(), size: z.string(), sellPriceCents: z.number(), canCook: z.boolean(), fromUsername: z.string() }),
    async handler(ctx, args) {
      await requireProfile(ctx, args.deviceSecret);
      const db = ctx.db<typeof schema>();
      const [row] = await db.select().from(schema.publicTank).where(eq(schema.publicTank.id, args.id));
      if (!row) throw new Error("That creature is not in the public tank anymore — someone may have taken it. The list below is fresh.");
      await db.delete(schema.publicTank).where(eq(schema.publicTank.id, row.id));
      return { species: row.species, label: row.label, rarity: row.rarity, size: row.size, sellPriceCents: row.sellPriceCents, canCook: row.canCook === 1, fromUsername: row.fromUsername };
    },
  }),
};
