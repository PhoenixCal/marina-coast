// Kids system (Selena, 2026-12-30): kids 6+ ask with massive rotating
// variety, parent Yes/No popup, Talk to [name], stats popup at the very
// top (never laid out in the swipe line), gifts left in their room,
// design their room yourself, backyard/balcony play, gentle autonomous
// moments at home, and Find my child in the Phone — with real
// cross-player child presence at the park and beach.
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { phoneDeviceSecret } from "./phone";
import { playChime, playKidRunning, playPageTurns } from "./sounds";
import { SUBJECTS } from "./evening";

type Say = (t: string, o?: { assertive?: boolean }) => void;
const btn = "min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]";
const btn2 = "min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg";
const box = "mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4";
const money = (c: number) => `$${(c / 100).toFixed(2)}`;

export interface Kid {
  id: number; name: string; age: number; whereabouts: string; withWhom: string;
  personality: string; likes: string; allowanceBalanceCents: number;
  kid: { happiness: number; hunger: number; energy: number; intelligence: Record<string, number>; memory: string[]; roomPaint: string; roomTheme: string; pendingGifts: string[] };
}
export interface KidRequest { id: number; childId: number; childName: string; itemName: string; priceCents: number; kind: string; detail: string; placeKey: string; }
interface WardrobeItem { id: number; name: string; color: string; homePlace: string; category: string; type: string; }

/** Where a child is, as a place key for presence + Go to my child. */
export function kidPlaceKey(whereabouts: string): string {
  const w = whereabouts.toLowerCase();
  if (w.includes("park")) return "park";
  if (w.includes("beach")) return "beach";
  if (w.includes("wonder toys")) return "toystore";
  if (w.includes("fresh and go")) return "grocery";
  if (w.includes("café") || w.includes("cafe")) return "cafe";
  if (w.includes("bakery")) return "bakery";
  if (w.includes("supreme reads")) return "bookstore";
  if (w.includes("library")) return "library";
  if (w.includes("pet shop")) return "cuddly";
  if (w.includes("clothing store")) return "store";
  if (w.includes("backyard")) return "backyard";
  if (w.includes("balcony")) return "balcony";
  if (w.includes("room")) return "room";
  return "home";
}

interface OtherKid { childName: string; age: number; parentUsername: string; place: string; placeLabel: string; }

/** Sync my children's whereabouts to the shared game and learn who
 *  else's children are out — real cross-player presence, throttled to
 *  changes only so it never churns the page or the database. */
export function useChildPresence(children: Kid[], say: Say) {
  const [others, setOthers] = useState<OtherKid[]>([]);
  const lastSync = useRef("");
  const toldRef = useRef("");
  const key = children.map((c) => `${c.name}:${kidPlaceKey(c.whereabouts)}`).join("|");
  useEffect(() => {
    if (children.length === 0) return;
    if (lastSync.current === key) return;
    lastSync.current = key;
    const kids = children.map((c) => ({ name: c.name, age: c.age, place: kidPlaceKey(c.whereabouts), placeLabel: c.whereabouts }));
    void api.syncChildPresence({ deviceSecret: phoneDeviceSecret(), kids })
      .then((r) => {
        setOthers(r.others as OtherKid[]);
        // Tell the parent who their child is playing with at park/beach.
        for (const mine of children) {
          const place = kidPlaceKey(mine.whereabouts);
          if (place !== "park" && place !== "beach") continue;
          const mates = (r.others as OtherKid[]).filter((o) => o.place === place);
          const sig = `${mine.name}@${place}:${mates.map((m) => m.childName + "/" + m.parentUsername).join(",")}`;
          if (mates.length > 0 && toldRef.current !== sig) {
            toldRef.current = sig;
            void playChime();
            say(`${mine.name} is playing together ${mine.whereabouts} with ${mates.map((m) => `${m.childName}, ${m.parentUsername}'s child`).join(", and ")}. Both parents are told — you know exactly who your child is with.`, { assertive: true });
          }
        }
      })
      .catch(() => { /* presence retries on next change */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return others;
}

export function KidAskPopup({ requests, say, invalidate }: { requests: KidRequest[]; say: Say; invalidate: () => void }) {
  const req = requests[0];
  const announced = useRef(0);
  useEffect(() => {
    if (req && announced.current !== req.id) {
      announced.current = req.id;
      void playChime();
      say(`Your child is asking you something. ${req.detail} Yes and No buttons are right here at the top.`, { assertive: true });
    }
  }, [req, say]);
  if (!req) return null;
  const answer = async (approve: boolean) => {
    try {
      const r = await api.respondShoppingRequest({ requestId: req.id, approve });
      say(r.narration, { assertive: true }); invalidate();
    } catch (e) { say(e instanceof Error ? e.message : "That answer did not go through."); }
  };
  return (
    <section className={box} role="dialog" aria-label={`${req.childName} is asking you`}>
      <h3 className="font-display text-xl font-semibold">{req.childName} is asking you</h3>
      <p className="mt-1 text-lg">{req.detail}{req.priceCents > 0 ? ` Price: ${money(req.priceCents)}.` : ""}</p>
      <div className="mt-3 grid gap-2">
        <button className={btn} aria-label={`Yes — say yes to ${req.childName}`} onClick={() => void answer(true)}>Yes — say yes to {req.childName}</button>
        <button className={btn2} aria-label={`No — say no kindly to ${req.childName}`} onClick={() => void answer(false)}>No — not this time, kindly</button>
      </div>
    </section>
  );
}

const PAINTS = ["soft sky blue", "warm peach", "mint green", "lavender purple", "sunny yellow", "bubblegum pink", "ocean teal", "cloud white with rainbow trim"];
const THEMES = ["ocean and beach", "stars and space", "rainbow cozy", "animals and nature", "music and dancing", "books and stories", "sports and games", "garden flowers"];

export function KidsPanel({ children, wardrobe, say, invalidate, placeKey, isHouse }: {
  children: Kid[]; wardrobe: WardrobeItem[]; say: Say; invalidate: () => void; placeKey?: string; isHouse: boolean;
}) {
  const [statsFor, setStatsFor] = useState<number | null>(null);
  const [talkFor, setTalkFor] = useState<number | null>(null);
  const [topics, setTopics] = useState<{ topic: string; label: string }[]>([]);
  const [giftFor, setGiftFor] = useState<number | null>(null);
  const [roomFor, setRoomFor] = useState<number | null>(null);
  const [readFor, setReadFor] = useState<number | null>(null);
  const autoTried = useRef(0);
  const renameRefs = useRef<Record<number, HTMLInputElement | null>>({});

  // Gentle autonomous moments at home: at most one check every few
  // minutes, server-throttled, chime + plain notice, never spammy.
  useEffect(() => {
    const t = window.setInterval(() => {
      const kid = children.find((c) => ["at home", "in their room", "in the backyard", "on the balcony"].includes(c.whereabouts));
      if (!kid || Date.now() - autoTried.current < 4 * 60 * 1000) return;
      autoTried.current = Date.now();
      void api.kidAuto({ childId: kid.id }).then((r) => {
        if (r.acted && r.narration) { if (/run|running|chasing|racing|zoom/i.test(r.narration)) { void playKidRunning().then(() => say(r.narration)); } else { void playChime(); say(r.narration); } invalidate(); }
      }).catch(() => { /* quiet */ });
    }, 60 * 1000);
    return () => window.clearInterval(t);
  }, [children, say, invalidate]);

  if (children.length === 0) return null;
  const run = async (fn: () => Promise<{ narration: string }>) => {
    try { const r = await fn(); say(r.narration); invalidate(); }
    catch (e) { say(e instanceof Error ? e.message : "That did not work."); }
  };
  const giftable = wardrobe.filter((w) => ["toy", "book", "furniture", "other", "accessory"].includes(w.category) && w.homePlace !== "kids-room" && w.homePlace !== "backyard");

  return (
    <section className={box} aria-label="Your children">
      <h3 className="font-display text-xl font-semibold">Your children</h3>
      {children.map((c) => (
        <div key={c.id} className="mt-4">
          <div className="mt-2 grid gap-2">
            <button className={btn} aria-label={`Talk to ${c.name} — right at the top. Food, clothes, places, room, feelings, dreams, everything, right for age ${c.age}`} aria-expanded={talkFor === c.id}
              onClick={async () => {
                if (talkFor === c.id) { setTalkFor(null); return; }
                try { const r = await api.kidTalk({ childId: c.id }); setTopics(r.topics); setTalkFor(c.id); say(r.narration); }
                catch (e) { say(e instanceof Error ? e.message : "Talk did not open."); }
              }}>
              Talk to {c.name} — top, everything they want
            </button>
            {talkFor === c.id && topics.map((t) => (
              <button key={t.topic} className={btn2} aria-label={`Say to ${c.name}: ${t.label}`}
                onClick={async () => {
                  try { const r = await api.kidTalk({ childId: c.id, topic: t.topic }); setTopics(r.topics); say(r.narration); invalidate(); }
                  catch (e) { say(e instanceof Error ? e.message : "That talk did not go through."); }
                }}>
                {t.label}
              </button>
            ))}
            {talkFor === c.id && (
              <>
                <button className={btn2} aria-label={`Give ${c.name} $5`} onClick={() => void run(() => api.kidGiveMoney({ childId: c.id, amountCents: 500 }))}>Give {c.name} $5.00</button>
                <button className={btn2} aria-label={`Call ${c.name} home`} onClick={() => void run(() => api.bringChildHome({ childId: c.id }))}>Call {c.name} home</button>
              </>
            )}
          </div>
          {/* Stats button at the very top for this child — popup only,
              never laid out in the swipe line. */}
          <button className={btn} aria-label={`${c.name}'s stats — age, hunger, energy, happiness, intelligence, where they are, likes`} aria-expanded={statsFor === c.id}
            onClick={() => { const open = statsFor !== c.id; setStatsFor(open ? c.id : null); if (open) say(`${c.name}'s stats are open below. Age ${c.age}. ${c.name} is ${c.whereabouts}${c.withWhom ? `, with ${c.withWhom}` : ""}.`); }}>
            {c.name}&rsquo;s stats
          </button>
          {statsFor === c.id && (
            <div className="mt-2 rounded-xl border border-[var(--border)] px-4 py-3" role="dialog" aria-label={`${c.name}'s stats`}>
              <p className="text-lg">{c.name}, age {c.age}. {c.name} is {c.personality}.</p>
              <p className="mt-1 text-lg">Where: {c.whereabouts}{c.withWhom ? `, with ${c.withWhom}` : ""}. Likes: {c.likes}.</p>
              <p className="mt-1 text-lg">Happiness {c.kid.happiness} out of 100. Hunger {c.kid.hunger} out of 100 — higher is fuller. Energy {c.kid.energy} out of 100.</p>
              <p className="mt-1 text-lg">Intelligence by subject: {Object.keys(c.kid.intelligence).length === 0 ? "just getting started — kids' books at Wonder Toys — toy store grow it." : Object.entries(c.kid.intelligence).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${s} ${n}`).join(", ") + "."}</p>
              <p className="mt-1 text-lg">Saved money: {money(c.allowanceBalanceCents)}. Room: {c.kid.roomPaint ? `painted ${c.kid.roomPaint}` : "not painted yet"}{c.kid.roomTheme ? `, ${c.kid.roomTheme} theme` : ""}.</p>
              {c.kid.memory.length > 0 && <p className="mt-1 text-lg">{c.name} remembers: {c.kid.memory.slice(0, 3).join("; ")}.</p>}
              <button className={`${btn2} mt-2`} onClick={() => setStatsFor(null)}>Close {c.name}&rsquo;s stats</button>
            </div>
          )}
          <p className="mt-2 text-lg">{c.name}, age {c.age} — {c.whereabouts}{c.withWhom ? `, with ${c.withWhom}` : ""}. {c.name} grows one year older every real week, and asks and talks always fit their age.</p>
          <details className="mt-2 rounded-xl border border-[var(--border)] px-3 py-2">
            <summary className="min-h-11 cursor-pointer text-lg">Rename {c.name} — fix the name you gave them</summary>
            <label className="mt-2 block text-base">New name for your child
              <input aria-label={`New name box for ${c.name}`} ref={(el) => { renameRefs.current[c.id] = el; }} defaultValue={c.name} autoComplete="off"
                className="mt-1 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 text-lg" />
            </label>
            <button className={`${btn} mt-2`} aria-label={`Save the name you gave your child`}
              onClick={() => { const n = (renameRefs.current[c.id]?.value ?? "").trim(); if (!n) { say("Type or dictate the name first."); return; } void run(() => api.renameChild({ childId: c.id, name: n })); }}>
              Save name — used everywhere
            </button>
          </details>
          <div className="mt-2 grid gap-2">
            {c.age >= 6 && (
              <button className={btn2} aria-label={`Let ${c.name} ask you something — money, a thing at this store, the park, the beach, a store, snacks, toys, books, homework, a sleepover idea, and much more`}
                onClick={() => void run(() => api.kidAsk({ childId: c.id, placeKey: placeKey ?? "" }))}>
                {c.name} wants to ask you something
              </button>
            )}
            <button className={btn2} aria-label={`${c.name} reads a kids' book and gains intelligence`} aria-expanded={readFor === c.id}
              onClick={() => setReadFor(readFor === c.id ? null : c.id)}>
              {c.name} reads a kids&rsquo; book
            </button>
            {readFor === c.id && SUBJECTS.map((s) => (
              <button key={s} className={btn2} aria-label={`${c.name} reads about ${s}`}
                onClick={async () => { await playPageTurns(); await run(() => api.kidRead({ childId: c.id, subject: s })); }}>
                Read about {s} — {c.name}&rsquo;s {s} intelligence: {c.kid.intelligence[s] ?? 0}
              </button>
            ))}
            <button className={btn2} aria-label={`Leave a gift in ${c.name}'s room as a surprise`} aria-expanded={giftFor === c.id}
              onClick={() => setGiftFor(giftFor === c.id ? null : c.id)}>
              Leave a gift in {c.name}&rsquo;s room
            </button>
            {giftFor === c.id && (giftable.length === 0
              ? <p className="text-lg">No giftable things yet. Buy a toy or kids&rsquo; book at Wonder Toys — toy store first, then leave it in {c.name}&rsquo;s room — even while {c.name} is at the park. {c.name} finds it coming home.</p>
              : giftable.slice(0, 12).map((w) => (
                <button key={w.id} className={btn2} aria-label={`Leave ${w.color ? w.color + " " : ""}${w.name} in ${c.name}'s room`}
                  onClick={() => void run(() => api.kidLeaveGift({ childId: c.id, itemId: w.id }))}>
                  Leave {w.color ? `${w.color} ` : ""}{w.name} in {c.name}&rsquo;s room
                </button>
              )))}
            <button className={btn2} aria-label={`Design ${c.name}'s room yourself — paint, theme, furniture, blankets, toys, bookshelf`} aria-expanded={roomFor === c.id}
              onClick={() => setRoomFor(roomFor === c.id ? null : c.id)}>
              Design {c.name}&rsquo;s room yourself
            </button>
            {roomFor === c.id && (
              <>
                {PAINTS.map((paint) => (
                  <button key={paint} className={btn2} aria-label={`Paint ${c.name}'s room ${paint}, $35`}
                    onClick={() => void run(() => api.kidDesignRoom({ childId: c.id, paint }))}>
                    Paint {c.name}&rsquo;s room {paint} — $35.00
                  </button>
                ))}
                {THEMES.map((theme) => (
                  <button key={theme} className={btn2} aria-label={`Give ${c.name}'s room a ${theme} theme`}
                    onClick={() => void run(() => api.kidDesignRoom({ childId: c.id, theme }))}>
                    {theme} theme for {c.name}&rsquo;s room
                  </button>
                ))}
                {giftable.slice(0, 12).map((w) => (
                  <div key={w.id} className="grid gap-2">
                    <button className={btn2} aria-label={`Put ${w.color ? w.color + " " : ""}${w.name} in ${c.name}'s room`}
                      onClick={() => void run(() => api.kidPlaceInRoom({ childId: c.id, itemId: w.id, dest: "room" }))}>
                      Put {w.color ? `${w.color} ` : ""}{w.name} in {c.name}&rsquo;s room
                    </button>
                    <button className={btn2} aria-label={`Put ${w.color ? w.color + " " : ""}${w.name} in the backyard`}
                      onClick={() => void run(() => api.kidPlaceInRoom({ childId: c.id, itemId: w.id, dest: "backyard" }))}>
                      Put {w.color ? `${w.color} ` : ""}{w.name} in the backyard
                    </button>
                  </div>
                ))}
              </>
            )}
            {isHouse
              ? <button className={btn2} aria-label={`${c.name} goes outside to play in the backyard`} onClick={() => void run(() => api.kidGoPlay({ childId: c.id, where: "backyard" }))}>{c.name} plays in the backyard</button>
              : <button className={btn2} aria-label={`${c.name} plays on the balcony — apartment outside time, park is an ask away`} onClick={() => void run(() => api.kidGoPlay({ childId: c.id, where: "balcony" }))}>{c.name} plays on the balcony</button>}
            <button className={btn2} aria-label={`${c.name} plays in their room`} onClick={() => void run(() => api.kidGoPlay({ childId: c.id, where: "room" }))}>{c.name} plays in their room</button>
            {(c.whereabouts !== "at home") && (
              <button className={btn2} aria-label={`Bring ${c.name} home`} onClick={() => void run(() => api.bringChildHome({ childId: c.id }))}>Bring {c.name} home</button>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}

export function FindMyChild({ children, others, say, onGoPlace, onGoHome }: {
  children: Kid[]; others: OtherKid[]; say: Say;
  onGoPlace: (placeKey: string, childName: string) => void; onGoHome: () => void;
}) {
  const [open, setOpen] = useState(false);
  if (children.length === 0) return null;
  const describe = (c: Kid) => {
    const place = kidPlaceKey(c.whereabouts);
    const mates = others.filter((o) => o.place === place && (place === "park" || place === "beach"));
    const withText = c.withWhom
      ? `, with ${c.withWhom}`
      : mates.length > 0
        ? `, playing together with ${mates.map((m) => `${m.childName}, ${m.parentUsername}'s child`).join(", and ")}`
        : place === "park" || place === "beach" ? ", playing on their own right now — no other children there yet" : "";
    return `${c.name} is ${c.whereabouts}${withText}.`;
  };
  return (
    <section className={box} aria-label="Find my child">
      <button className={btn} aria-label="Find my child — where they are, who they are with, and Go to my child" aria-expanded={open}
        onClick={() => {
          const next = !open; setOpen(next);
          if (next) say(children.map(describe).join(" ") + " Go to my child buttons are right below each child.");
        }}>
        Find my child
      </button>
      {open && children.map((c) => (
        <div key={c.id} className="mt-3">
          <p className="text-lg">{describe(c)}</p>
          <button className={`${btn2} mt-2`} aria-label={`Go to my child ${c.name} — walk there`}
            onClick={() => {
              const place = kidPlaceKey(c.whereabouts);
              if (["home", "room", "backyard", "balcony"].includes(place)) { say(`Walking home to ${c.name}.`); onGoHome(); }
              else { say(`Walking to ${c.name}, ${c.whereabouts}.`); onGoPlace(place, c.name); }
            }}>
            Go to my child — {c.name}
          </button>
        </div>
      ))}
    </section>
  );
}

/** Talk in the Phone tab, right beside Find my child (Selena,
 *  2026-12-31): kids tell you what they want — room, food, clothes,
 *  places, everything — always right for their age. */
export function TalkToKids({ children, say, invalidate }: { children: Kid[]; say: Say; invalidate: () => void }) {
  const [talkFor, setTalkFor] = useState<number | null>(null);
  const [topics, setTopics] = useState<{ topic: string; label: string }[]>([]);
  if (children.length === 0) return null;
  return (
    <section className={box} aria-label="Talk to my child">
      <h3 className="font-display text-xl font-semibold">Talk to my child — Phone</h3>
      <p className="mt-1 text-base">Right beside Find my child. Your kids tell you what they want: their room, food, clothes, places to go, feelings, dreams — everything, always right for their age. They grow one year older every real week.</p>
      {children.map((c) => (
        <div key={c.id} className="mt-3 grid gap-2">
          <button className={btn} aria-label={`Talk to ${c.name}, age ${c.age}`} aria-expanded={talkFor === c.id}
            onClick={async () => {
              if (talkFor === c.id) { setTalkFor(null); return; }
              try { const r = await api.kidTalk({ childId: c.id }); setTopics(r.topics); setTalkFor(c.id); say(r.narration); }
              catch (e) { say(e instanceof Error ? e.message : "Talk did not open."); }
            }}>
            Talk to {c.name}
          </button>
          {talkFor === c.id && topics.map((t) => (
            <button key={t.topic} className={btn2} aria-label={`Say to ${c.name}: ${t.label}`}
              onClick={async () => {
                try { const r = await api.kidTalk({ childId: c.id, topic: t.topic }); setTopics(r.topics); say(r.narration); invalidate(); }
                catch (e) { say(e instanceof Error ? e.message : "That talk did not go through."); }
              }}>
              {t.label}
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}

/** My children tab (Selena, 2027-01-01): only when you have children.
 *  Text your children; they text back about their room and everything
 *  else. Message boxes are uncontrolled refs so dictation is never
 *  wiped by polling, with a Read back button before Send. */
export function MyChildrenTab({ children, say, invalidate }: { children: Kid[]; say: Say; invalidate: () => void }) {
  const draftRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const [thread, setThread] = useState<Record<number, { from: string; body: string }[]>>({});
  if (children.length === 0) return null;
  const send = async (c: Kid) => {
    const body = (draftRefs.current[c.id]?.value ?? "").trim();
    if (!body) { say(`Type or dictate a text to ${c.name} first, then tap Send text to ${c.name}.`); return; }
    try {
      const r = await api.kidText({ childId: c.id, body });
      setThread((prev) => ({ ...prev, [c.id]: [...(prev[c.id] ?? []), { from: "You", body }, { from: c.name, body: r.reply }] }));
      if (draftRefs.current[c.id]) draftRefs.current[c.id]!.value = "";
      void playChime();
      say(r.narration);
      invalidate();
    } catch (e) { say(e instanceof Error ? e.message : "That text did not go through."); }
  };
  return (
    <section className={box} aria-label="My children — text your children">
      <h3 className="font-display text-xl font-semibold">My children — text your children</h3>
      <p className="mt-1 text-base">Text your children here and they text you back — about how they want their room decorated, food, clothes, places to go, feelings, and everything else. Ask them anything.</p>
      {children.map((c) => (
        <div key={c.id} className="mt-4 rounded-xl border border-[var(--border)] px-4 py-4">
          <h4 className="text-lg font-semibold">{c.name}, age {c.age} — {c.whereabouts}</h4>
          {(thread[c.id] ?? []).map((m, i) => (
            <p key={i} className="mt-2 text-base"><strong>{m.from}:</strong> {m.body}</p>
          ))}
          <label className="mt-3 block text-lg" htmlFor={`kid-text-${c.id}`}>Text {c.name}</label>
          <textarea id={`kid-text-${c.id}`} rows={3}
            ref={(el) => { draftRefs.current[c.id] = el; }}
            aria-label={`Text ${c.name} — type or dictate your message, swipe back to read it, then Send`}
            placeholder={`Hi ${c.name}! How do you want your room decorated?`}
            className="mt-1 w-full rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-lg" />
          <button className={`${btn2} mt-2`} aria-label={`Read back my text to ${c.name} before sending`}
            onClick={() => { const v = (draftRefs.current[c.id]?.value ?? "").trim(); say(v ? `Your text to ${c.name} says: ${v}` : `Your text box for ${c.name} is empty. Type or dictate first.`); }}>
            Read back my text to {c.name}
          </button>
          <button className={`${btn} mt-2`} aria-label={`Send text to ${c.name}`} onClick={() => void send(c)}>
            Send text to {c.name}
          </button>
          <button className={`${btn2} mt-2`} aria-label={`Ask ${c.name} how they want their room decorated`}
            onClick={async () => {
              try {
                const body = `Hi ${c.name}! How do you want your room decorated?`;
                const r = await api.kidText({ childId: c.id, body });
                setThread((prev) => ({ ...prev, [c.id]: [...(prev[c.id] ?? []), { from: "You", body }, { from: c.name, body: r.reply }] }));
                void playChime(); say(r.narration); invalidate();
              } catch (e) { say(e instanceof Error ? e.message : "That text did not go through."); }
            }}>
            Ask {c.name}: how do you want your room decorated?
          </button>
        </div>
      ))}
    </section>
  );
}
