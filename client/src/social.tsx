// Apartments tab (Selena, 2026-12-29): the directory under Harbor
// Complex — apartment complex. Apartment 1, username underneath;
// tap a home and a popup offers Knock or Ring the doorbell, and the
// resident answers Open door or Not now. Invite players sits at the
// top: accepting tells the guest where to come, basket and all.
// Together activities work anywhere — amenities, beach, eating
// together, going places together. Send a basket works in every
// store and from a home popup: pick the player, fill it with
// anything, pay, and it sends automatically to their mailbox by
// their front door — You have mail, Check mailbox, Collect gift.
// Real phone notifications live in Settings.

import { useCallback, useEffect, useRef, useState } from "react";
import { api, type ApiResponse } from "./api";
import { phoneDeviceSecret } from "./phone";
import { playChime, playDoorbell, playKnock } from "./sounds";

type Homes = ApiResponse<typeof api, "listHomes">;
type Home = Homes["homes"][number];
type DoorVisits = ApiResponse<typeof api, "listDoorVisits">;
type Gifts = ApiResponse<typeof api, "listGifts">;

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SocialPlayer {
  name: string;
  isCreator: boolean;
  homeKind: "apartment" | "house";
  houseNumber: number | null;
  houseBedrooms: number;
  apartmentTier: "basic" | "luxury";
  apartmentBedrooms: number;
  apartmentFloor: number;
  apartmentDescription: string;
  roomCustomizations: Record<string, { name: string; kind: string; wallColor?: string; flooring?: string }>;
  houseWallColor: string;
  houseFlooring: string;
}

export function homeLabelFor(player: SocialPlayer): {
  homeKind: "apartment" | "house"; homeLabel: string; homeDetail: string;
  houseNumber: number | null; houseBedrooms: number;
  apartmentTier: "basic" | "luxury"; apartmentBedrooms: number; apartmentFloor: number;
} {
  const rooms = Object.values(player.roomCustomizations)
    .map((r) => `${r.name}${r.wallColor ? ` painted ${r.wallColor}` : ""}${r.flooring ? ` with ${r.flooring} flooring` : ""}`)
    .join("; ");
  if (player.homeKind === "house" && player.houseNumber) {
    return {
      homeKind: "house",
      houseNumber: player.houseNumber,
      houseBedrooms: player.houseBedrooms,
      apartmentTier: player.apartmentTier,
      apartmentBedrooms: player.apartmentBedrooms,
      apartmentFloor: player.apartmentFloor,
      homeLabel: `House ${player.houseNumber} in Marina Bay — ${player.houseBedrooms}-bedroom beach house`,
      homeDetail: `A ${player.houseBedrooms}-bedroom Marina Bay beach house. Walls are ${player.houseWallColor}, floors are ${player.houseFlooring}.${rooms ? ` Rooms: ${rooms}.` : ""} Living room, bedroom, talking mirror, materials closet, bathroom, aquarium, patio door, and kitchen, in that order — decorations and all.`,
    };
  }
  // No apartment number from the client: floor + bedrooms doubled
  // up (every basic 1-bedroom was "Apartment 11"). The server gives
  // every player a unique number and builds the label from these
  // facts, so every apartment is labeled with its resident.
  return {
    homeKind: "apartment",
    houseNumber: null,
    houseBedrooms: player.houseBedrooms,
    apartmentTier: player.apartmentTier,
    apartmentBedrooms: player.apartmentBedrooms,
    apartmentFloor: player.apartmentFloor,
    homeLabel: `${player.name}'s apartment at Harbor Complex — ${player.apartmentTier}, floor ${player.apartmentFloor}, ${player.apartmentBedrooms} bedroom${player.apartmentBedrooms === 1 ? "" : "s"}`,
    homeDetail: `A ${player.apartmentTier} ${player.apartmentBedrooms}-bedroom Harbor Complex apartment on floor ${player.apartmentFloor}.${rooms ? ` Rooms: ${rooms}.` : ""} Living room, bedroom, talking mirror, materials closet, bathroom, aquarium, patio door, and kitchen, in that order — decorations and all.`,
  };
}

const GIFT_COMBOS = [
  { id: "goodies", label: "Basket of goodies — $25", hint: "Chocolate truffles, butter cookies, strawberry jam, sparkling lemonade, in a ribbon basket" },
  { id: "random", label: "Random surprise basket — $20", hint: "Four surprise cute things picked at random, in a ribbon basket" },
  { id: "chocolate-teddy", label: "Chocolate and a teddy bear — $22", hint: "A box of chocolates and a soft warm-brown teddy bear" },
  { id: "mug", label: "Decorative mug gift — $15", hint: "A seafoam-green seashell mug with hot chocolate mix" },
  { id: "cozy", label: "Cozy night basket — $30", hint: "A dusty-blue throw blanket, vanilla candle, and chamomile tea" },
  { id: "beach", label: "Beach day basket — $24", hint: "A striped coral beach towel, sunscreen, and a seashell necklace" },
] as const;


const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Mailbox by the front door (Selena, 2026-12-29): "You have
 *  mail" when a gift is waiting, Check mailbox tells who sent
 *  what, Collect gift brings it inside. Shown at home by the
 *  front door and in the Apartments tab. */
export function MailboxPanel({
  say,
  invalidate,
}: {
  say: (text: string) => void;
  invalidate: () => void;
}) {
  const secretRef = useRef("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();
  const secret = secretRef.current;
  const [gifts, setGifts] = useState<Gifts | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const fresh = await api.listGifts({ deviceSecret: secret });
      // Only re-render on a real change: a fresh object every 15
      // seconds rebuilt this panel under VoiceOver forever.
      setGifts((prev) => (JSON.stringify(prev) === JSON.stringify(fresh) ? prev : fresh));
    } catch {
      // Phone still setting up; the next refresh will land.
    }
  }, [secret]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 15000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const waiting = gifts?.waiting ?? [];
  const checkMailbox = async () => {
    const fresh = await api.listGifts({ deviceSecret: secret }).catch(() => gifts);
    if (fresh) setGifts(fresh);
    const mail = fresh?.waiting ?? [];
    setOpen(true);
    say(
      mail.length === 0
        ? "You check your mailbox by your front door. No mail right now — when another player sends you a gift basket, it will wait right here and you will hear, You have mail."
        : `You have mail! ${mail.length} gift${mail.length === 1 ? "" : "s"} in your mailbox by your front door: ${mail.map((g) => `a ${g.title} from ${g.fromUsername}, with ${g.itemNames.join(", ")} inside`).join("; ")}. Tap Collect gift under each one to bring it inside.`,
    );
  };

  return (
    <div className="mt-5 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Mailbox by your front door</h3>
      <p className="mt-1 text-lg">
        {waiting.length > 0
          ? `You have mail! ${waiting.length} gift${waiting.length === 1 ? "" : "s"} waiting in your mailbox.`
          : "No mail right now. Gift baskets other players send you wait right here."}
      </p>
      <button
        type="button"
        aria-expanded={open}
        aria-label={waiting.length > 0 ? `Check mailbox — you have mail, ${waiting.length} gift${waiting.length === 1 ? "" : "s"} waiting` : "Check mailbox by your front door"}
        onClick={() => void checkMailbox()}
        className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
      >
        Check mailbox
        <span className="block text-sm font-normal opacity-90">
          {waiting.length > 0 ? "You have mail — hear who sent it and what is inside" : "Hear if any gift is waiting for you"}
        </span>
      </button>
      {open && waiting.length > 0 && (
        <ul className="mt-3 space-y-3">
          {waiting.map((gift) => (
            <li key={gift.id} className="rounded-xl border border-[var(--border)] px-4 py-3">
              <p className="text-lg">
                A {gift.title} from {gift.fromUsername}. Inside: {gift.itemNames.join(", ")}.
              </p>
              <button
                type="button"
                disabled={busy}
                aria-label={`Collect gift — the ${gift.title} from ${gift.fromUsername}, from your mailbox`}
                onClick={async () => {
                  if (busy) return;
                  setBusy(true);
                  try {
                    const collected = await api.collectGift({ deviceSecret: secret, giftId: gift.id });
                    const added = await api.addCollectedGift({ giftId: gift.id, contents: collected.contents });
                    say(`${collected.narration} ${added.narration}`);
                  } catch (err) {
                    say(`That didn't work: ${err instanceof Error ? err.message : "Something went wrong."}`);
                  } finally {
                    setBusy(false);
                    void refresh();
                    invalidate();
                  }
                }}
                className="mt-2 min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]"
              >
                Collect gift
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export interface StoreBasketItem {
  id: number;
  name: string;
  type: string;
  category: string;
  color: string;
  priceCents: number;
  section: string;
  status: string;
}

/** Send a basket, in every store (Selena, 2026-12-29): pick
 *  which player it is for, fill the basket with anything in the
 *  store using the Put in basket buttons, pay, and it sends
 *  automatically to their mailbox. The basket lives in this
 *  player's own save, separate from the regular cart. */
export function StoreBasketPanel({
  storeLabel,
  basketItems,
  say,
  invalidate,
}: {
  storeLabel: string;
  basketItems: StoreBasketItem[];
  say: (text: string) => void;
  invalidate: () => void;
}) {
  const secretRef = useRef("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();
  const secret = secretRef.current;
  const [open, setOpen] = useState(basketItems.length > 0);
  const [homes, setHomes] = useState<Homes | null>(null);
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let stopped = false;
    void api.listHomes({ deviceSecret: secret })
      .then((h) => { if (!stopped) setHomes(h); })
      .catch(() => undefined);
    return () => { stopped = true; };
  }, [secret]);

  const others = (homes?.homes ?? []).filter((h) => !h.isMe);
  const recipient = others.find((h) => h.id === toId);
  const unpaid = basketItems.filter((i) => i.status === "gift-basket");
  const paidItems = basketItems.filter((i) => i.status === "gift-basket-paid");
  const unpaidTotal = unpaid.reduce((sum, i) => sum + i.priceCents, 0);
  const paidTotal = paidItems.reduce((sum, i) => sum + i.priceCents, 0);

  const sendBasket = async () => {
    if (busy) return;
    if (!recipient) {
      say("Pick who the basket is for first, in the Send this basket to list — every player is listed with where they live.");
      return;
    }
    if (basketItems.length === 0) {
      say(`Your gift basket is empty. What would you like to send ${recipient.username}? Pick anything in ${storeLabel} and tap its Put in basket button — food, groceries, clothing, anything in the store.`);
      return;
    }
    setBusy(true);
    try {
      const paidBasket = await api.payForGiftBasket({});
      const sent = await api.sendGift({
        deviceSecret: secret,
        toId: recipient.id,
        title: `gift basket from ${storeLabel}`.slice(0, 120),
        contents: paidBasket.contents,
      });
      await api.clearGiftBasket({});
      say(`${paidBasket.narration} ${sent.narration}`);
    } catch (err) {
      say(`That didn't work: ${err instanceof Error ? err.message : "Something went wrong."} Your basket is safe — nothing was sent, and a paid basket never charges you twice.`);
    } finally {
      setBusy(false);
      invalidate();
    }
  };

  return (
    <section aria-labelledby="send-basket-heading" className="mt-6 rounded-xl border-2 border-[var(--accent)] bg-[var(--surface)] px-4 py-4">
      <h3 id="send-basket-heading" className="font-display text-xl font-semibold">Send a basket</h3>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Send a basket from ${storeLabel} — pick a player, fill it with anything in this store${basketItems.length > 0 ? `, ${basketItems.length} things in your basket now` : ""}`}
        onClick={() => {
          setOpen(!open);
          say(open
            ? "Send a basket closed. Your basket keeps everything in it."
            : `Send a basket is open. First pick who it is for below. Then, what would you like to send them? Pick anything in ${storeLabel} — food, groceries, clothing, anything in the store — and tap Put in basket on it, as many things as you like. Then pay here and it sends automatically to their mailbox by their front door. Your regular shopping cart stays separate.`);
        }}
        className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]"
      >
        Send a basket
        <span className="block text-sm font-normal opacity-90">
          {basketItems.length > 0
            ? `${basketItems.length} thing${basketItems.length === 1 ? "" : "s"} in your basket${recipient ? ` for ${recipient.username}` : ""} — tap to pick who it is for and send it`
            : "Pick a player, fill it with anything in this store, and it sends to their mailbox"}
        </span>
      </button>
      {open && (
        <div className="mt-4">
          <label htmlFor="store-basket-to" className="block text-lg font-medium">
            Send this basket to
          </label>
          <select
            id="store-basket-to"
            value={toId}
            onChange={(event) => {
              setToId(event.target.value);
              const picked = others.find((h) => h.id === event.target.value);
              if (picked) {
                say(`This basket is for ${picked.username}, who lives at ${picked.homeLabel}. What would you like to send ${picked.username}? Put anything from ${storeLabel} in the basket, then pay and send it here — it goes automatically to ${picked.username}'s mailbox.`);
              }
            }}
            className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg"
          >
            <option value="">Pick a player</option>
            {others.map((home) => (
              <option key={home.id} value={home.id}>
                {home.username} — {home.homeLabel}, {home.username} lives here
              </option>
            ))}
          </select>
          {homes && others.length === 0 && (
            <p className="mt-2 text-base text-[var(--dim)]">
              No other players yet. When friends join Marina Coast, you can send them baskets from any store.
            </p>
          )}
          <p className="mt-3 text-base leading-relaxed">
            What would you like to send them? Browse {storeLabel} below and tap
            <strong> Put in basket</strong> on anything — as many things as you like, instead of
            your grocery cart. This basket is only yours until you send it.
          </p>
          {basketItems.length === 0 ? (
            <p className="mt-2 text-base text-[var(--dim)]">Your gift basket is empty right now.</p>
          ) : (
            <>
              <h4 className="mt-3 text-lg font-semibold">
                In your gift basket{recipient ? ` for ${recipient.username}` : ""}
              </h4>
              <ul className="mt-2 space-y-2">
                {basketItems.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-3 rounded-xl border border-[var(--border)] px-4 py-3">
                    <span className="text-lg capitalize">
                      {item.color ? `${item.color} ` : ""}{item.name.toLowerCase()} — {money(item.priceCents)}
                      {item.status === "gift-basket-paid" && (
                        <span className="block text-sm normal-case text-[var(--dim)]">Already paid for — ready to send</span>
                      )}
                    </span>
                    {item.status === "gift-basket" && (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Take the ${item.color ? `${item.color} ` : ""}${item.name.toLowerCase()} out of the gift basket`}
                        onClick={async () => {
                          try {
                            const result = await api.removeFromCart({ id: item.id });
                            say(result.narration);
                          } catch (err) {
                            say(`That didn't work: ${err instanceof Error ? err.message : "Something went wrong."}`);
                          } finally {
                            invalidate();
                          }
                        }}
                        className="min-h-11 shrink-0 rounded-lg border border-[var(--border)] px-3 py-2 text-base"
                      >
                        Take out
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-base">
                {unpaid.length > 0 && <>To pay: {money(unpaidTotal)}. </>}
                {paidItems.length > 0 && <>Already paid: {money(paidTotal)}. </>}
                {recipient
                  ? `Sending to ${recipient.username} at ${recipient.homeLabel}.`
                  : "Pick who it is for above, then pay and send."}
              </p>
            </>
          )}
          <button
            type="button"
            disabled={busy}
            aria-label={recipient
              ? `Pay ${money(unpaidTotal)} and send this basket to ${recipient.username} automatically`
              : "Pay and send this basket — pick a player first"}
            onClick={() => void sendBasket()}
            className="mt-3 min-h-13 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-semibold text-[var(--on-accent)]"
          >
            {unpaid.length > 0
              ? `Pay ${money(unpaidTotal)} and send the basket${recipient ? ` to ${recipient.username}` : ""}`
              : `Send the basket${recipient ? ` to ${recipient.username}` : ""}`}
            <span className="block text-sm font-normal opacity-90">
              It sends automatically to their mailbox by their front door
            </span>
          </button>
        </div>
      )}
    </section>
  );
}

export function ApartmentsPanel({
  player,
  wardrobe,
  cart = [],
  say,
  invalidate,
  onGoPlace,
}: {
  player: SocialPlayer;
  wardrobe: { id: number; name: string; type: string; category: string; color: string; priceCents: number; homePlace: string }[];
  cart?: StoreBasketItem[];
  say: (text: string, opts?: { assertive?: boolean }) => void;
  invalidate: () => void;
  onGoPlace: (place: string, label: string) => void;
}) {
  const secretRef = useRef("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();
  const secret = secretRef.current;
  const [homes, setHomes] = useState<Homes | null>(null);
  const [visits, setVisits] = useState<DoorVisits | null>(null);
  const [openHomeId, setOpenHomeId] = useState<string | null>(null);
  const [giftToId, setGiftToId] = useState<string>("");
  const [basketForId, setBasketForId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sayRef = useRef(say);
  sayRef.current = say;

  const refresh = useCallback(async () => {
    try {
      const [h, v] = await Promise.all([
        api.listHomes({ deviceSecret: secret }),
        api.listDoorVisits({ deviceSecret: secret }),
      ]);
      setHomes(h);
      setVisits(v);
    } catch {
      // Phone still setting up; the next refresh will land.
    }
  }, [secret]);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => void refresh(), 10000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  const run = async (fn: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    try {
      const narration = await fn();
      say(narration);
    } catch (err) {
      say(`That didn't work: ${err instanceof Error ? err.message : "Something went wrong."}`);
    } finally {
      setBusy(false);
      void refresh();
      invalidate();
    }
  };

  const basketContents = wardrobe.filter((w) => w.homePlace === "gift-basket");
  const storeBasketItems = cart.filter(
    (c) => c.status === "gift-basket" || c.status === "gift-basket-paid",
  );
  const sendStoreBasketTo = async (home: Home) => {
    const paidBasket = await api.payForGiftBasket({});
    const sent = await api.sendGift({
      deviceSecret: secret, toId: home.id,
      title: "gift basket from a Marina Coast store",
      contents: paidBasket.contents,
    });
    await api.clearGiftBasket({});
    return `${paidBasket.narration} ${sent.narration}`;
  };
  const togetherName = visits?.togetherName || homes?.togetherName || "";
  const others = (homes?.homes ?? []).filter((h) => !h.isMe);
  const apartments = (homes?.homes ?? []).filter((h) => h.homeKind === "apartment");
  const houses = (homes?.homes ?? []).filter((h) => h.homeKind === "house");

  const renderHome = (home: Home) => (
    <li key={home.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
      <button
        type="button"
        aria-expanded={openHomeId === home.id}
        aria-label={`${home.homeLabel}. ${home.username}${home.isCreator ? ", Creator," : ""} lives here${home.isMe ? ", this is you" : ""}${home.online ? ", online now" : ""}. ${home.isMe ? "Double-tap for your home." : "Double-tap for knock and doorbell."}`}
        onClick={() => {
          setOpenHomeId(openHomeId === home.id ? null : home.id);
          say(
            openHomeId === home.id
              ? `${home.homeLabel} closed.`
              : home.isMe
                ? `${home.homeLabel}. ${home.username} lives here — this is you. ${home.homeDetail}`
                : `${home.homeLabel}. ${home.username} lives here. ${home.homeDetail} Knock, ring the doorbell, invite ${home.username} over, or send a gift — the buttons are right below.`,
          );
        }}
        className="min-h-12 w-full text-left"
      >
        <span className="block text-lg font-semibold">{home.homeLabel}</span>
        <span className="block text-base text-[var(--dim)]">
          {home.username}{home.isCreator ? " · Creator" : ""} lives here{home.isMe ? " — this is you" : ""}{home.online ? " · online now" : ""}
        </span>
      </button>
      {openHomeId === home.id && (
        <div className="mt-3 space-y-2" role="group" aria-label={home.isMe ? `Your home, ${home.homeLabel}` : `Visit ${home.username} at ${home.homeLabel}`}>
          {home.isMe && <p className="text-base">{home.homeLabel} — {home.username} lives here, this is you. {home.homeDetail}</p>}
          {!home.isMe && (<>
          <button type="button" disabled={busy}
            aria-label={`Knock on ${home.username}'s front door at ${home.homeLabel}`}
            onClick={() => void run(async () => {
              await playKnock();
              await delay(300);
              return (await api.knockOnDoor({ deviceSecret: secret, toId: home.id, kind: "knock" })).narration;
            })}
            className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
            Knock on the door
          </button>
          <button type="button" disabled={busy}
            aria-label={`Ring ${home.username}'s doorbell at ${home.homeLabel}`}
            onClick={() => void run(async () => {
              await playDoorbell();
              await delay(300);
              return (await api.knockOnDoor({ deviceSecret: secret, toId: home.id, kind: "doorbell" })).narration;
            })}
            className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
            Ring the doorbell
          </button>
          <button type="button" disabled={busy}
            aria-label={`Invite ${home.username} over to your home, ${homes?.me.homeLabel ?? "your home"}, where you live — ${home.username} lives at ${home.homeLabel}`}
            onClick={() => void run(async () =>
              (await api.inviteToHome({ deviceSecret: secret, toId: home.id })).narration)}
            className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
            Invite {home.username} over
          </button>
          <button type="button" disabled={busy} aria-expanded={basketForId === home.id}
            aria-label={`Send a basket to ${home.username} at ${home.homeLabel}`}
            onClick={() => {
              setBasketForId(basketForId === home.id ? null : home.id);
              setGiftToId(home.id);
              say(basketForId === home.id
                ? `Send a basket to ${home.username} closed.`
                : `Send a basket to ${home.username}, who lives at ${home.homeLabel}. Pick a basket below, or fill one with anything in any store using Send a basket there — it goes automatically to ${home.username}'s mailbox by their front door.`);
            }}
            className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]">
            Send a basket to {home.username}
            <span className="block text-sm font-normal opacity-90">It goes to their mailbox by their front door</span>
          </button>
          {basketForId === home.id && (
            <div className="space-y-2" role="group" aria-label={`What basket to send ${home.username}`}>
              {storeBasketItems.length > 0 && (
                <button type="button" disabled={busy}
                  aria-label={`Pay and send your store gift basket with ${storeBasketItems.map((i) => i.name).join(", ")} to ${home.username}`}
                  onClick={() => void run(async () => sendStoreBasketTo(home))}
                  className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]">
                  Send my store basket to {home.username}
                  <span className="block text-sm font-normal opacity-90">
                    In it: {storeBasketItems.map((i) => i.name).join(", ")}
                  </span>
                </button>
              )}
              {basketContents.length > 0 && (
                <button type="button" disabled={busy}
                  aria-label={`Send my customized gift basket with ${basketContents.map((i) => i.name).join(", ")} to ${home.username}`}
                  onClick={() => void run(async () => {
                    const sent = await api.sendGift({
                      deviceSecret: secret, toId: home.id,
                      title: "customized gift basket",
                      contents: basketContents.map((i) => ({
                        name: i.name, type: i.type,
                        category: i.category as never, color: i.color, priceCents: i.priceCents,
                      })),
                    });
                    await api.emptyGiftBasket({ itemIds: basketContents.map((i) => i.id) });
                    return sent.narration;
                  })}
                  className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
                  Send my customized basket to {home.username}
                  <span className="block text-sm font-normal text-[var(--dim)]">
                    From your supplies closet: {basketContents.map((i) => i.name).join(", ")}
                  </span>
                </button>
              )}
              {GIFT_COMBOS.map((combo) => (
                <button key={combo.id} type="button" disabled={busy}
                  aria-label={`Send the ${combo.label} to ${home.username} — ${combo.hint}`}
                  onClick={() => void run(async () => {
                    const bought = await api.buyGiftCombo({ combo: combo.id });
                    const sent = await api.sendGift({
                      deviceSecret: secret, toId: home.id,
                      title: bought.title, contents: bought.contents,
                    });
                    return `${bought.narration} ${sent.narration}`;
                  })}
                  className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
                  {combo.label} — to {home.username}
                  <span className="block text-sm font-normal text-[var(--dim)]">{combo.hint}</span>
                </button>
              ))}
              <p className="text-base text-[var(--dim)]">
                Want to choose every thing yourself? Go to any store — grocery, restaurant, café,
                clothing, anywhere — tap Send a basket at the top, pick {home.username}, and put
                anything in the store in the basket.
              </p>
            </div>
          )}
          </>)}
          {player.isCreator && !home.isMe && (
            <button type="button"
              aria-label={`Go inside ${home.username}'s home — Creator only`}
              onClick={() => say(`You go inside ${home.homeLabel}, where ${home.username} lives, Creator. ${home.homeDetail} You can explore their place and hear how it looks, decorations and all.`)}
              className="min-h-12 w-full rounded-xl border-2 border-[var(--accent)] px-4 py-3 text-left text-lg font-medium">
              Go inside — Creator
            </button>
          )}
        </div>
      )}
    </li>
  );

  return (
    <section aria-labelledby="apartments-heading" className="mt-6">
      <h2 id="apartments-heading" className="font-display text-2xl font-semibold">
        Harbor Complex — apartment complex
      </h2>
      <p className="mt-1 text-base leading-relaxed">
        Every house and apartment is labeled with the person living in it. Apartment number first,
        then who lives there underneath — your own home is in the list too, marked this is you.
        Tap a home, then knock or ring the doorbell — they get a notification and can
        open the door or say not now. Marina Bay houses are listed too.
        {homes ? ` Your home is labeled ${homes.me.homeLabel} — ${homes.me.username} lives here, this is you.` : ""}
      </p>

      {(visits?.pending ?? []).length > 0 && (
        <div className="mt-5 rounded-xl border-2 border-[var(--accent)] bg-[var(--accent-soft)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">At your door</h3>
          <ul className="mt-3 space-y-3">
            {visits!.pending.map((visit) => (
              <li key={visit.id}>
                <p className="text-lg">
                  {visit.kind === "invite"
                    ? `${visit.fromUsername} invited you over${visit.homeLabel ? ` to ${visit.homeLabel}` : ""}.`
                    : visit.kind === "doorbell"
                      ? `${visit.fromUsername} rang your doorbell.`
                      : `${visit.fromUsername} is knocking on your front door.`}
                </p>
                <div className="mt-2 flex gap-2">
                  <button type="button" disabled={busy}
                    aria-label={visit.kind === "invite" ? `Accept ${visit.fromUsername}'s invitation` : `Open the door for ${visit.fromUsername}`}
                    onClick={() => void run(async () =>
                      (await api.respondDoorVisit({ deviceSecret: secret, visitId: visit.id, accept: true })).narration)}
                    className="min-h-12 flex-1 rounded-xl bg-[var(--accent)] px-4 py-3 text-lg font-medium text-[var(--on-accent)]">
                    {visit.kind === "invite" ? "Accept" : "Open door"}
                  </button>
                  <button type="button" disabled={busy}
                    aria-label={`Not now — decline ${visit.fromUsername} kindly`}
                    onClick={() => void run(async () =>
                      (await api.respondDoorVisit({ deviceSecret: secret, visitId: visit.id, accept: false })).narration)}
                    className="min-h-12 flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-medium">
                    Not now
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      <MailboxPanel say={say} invalidate={invalidate} />

      <h3 className="font-display mt-7 text-xl font-semibold">Invite players over</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        Invite anyone to your home. They get an Accept or Not now notification, and accepting
        tells them exactly where you are. They can bring a basket, and you can eat together.
      </p>
      {others.length === 0 ? (
        <p className="mt-3 text-base text-[var(--dim)]">
          No other players yet. When friends join Marina Coast, they will live here in the directory.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {others.map((home) => (
            <li key={`invite-${home.id}`}>
              <button type="button" disabled={busy}
                aria-label={`Invite ${home.username} over to your home`}
                onClick={() => void run(async () =>
                  (await api.inviteToHome({ deviceSecret: secret, toId: home.id })).narration)}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
                Invite {home.username} over
                <span className="block text-sm font-normal text-[var(--dim)]">{home.homeLabel} — {home.username} lives there</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {togetherName && (
        <div className="mt-7 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
          <h3 className="font-display text-xl font-semibold">Together with {togetherName}</h3>
          <p className="mt-1 text-base text-[var(--dim)]">
            You are together right now. Do things together anywhere — not just the beach.
          </p>
          <div className="mt-3 space-y-2">
            {(
              [
                ["amenities", "Walk to the Harbor Complex amenities together", "Pool, hot tub, sauna, and gym"],
                ["beach", "Walk the beach together", "Harbor Bay, waves and shells"],
                ["eat", "Eat together from a gift basket", "Share every good thing in it"],
              ] as const
            ).map(([activity, label, hint]) => (
              <button key={activity} type="button" disabled={busy}
                aria-label={`${label} with ${togetherName}`}
                onClick={() => void run(async () =>
                  (await api.togetherActivity({ deviceSecret: secret, activity })).narration)}
                className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
                {label}
                <span className="block text-sm font-normal text-[var(--dim)]">{hint}</span>
              </button>
            ))}
            <button type="button" disabled={busy}
              aria-label={`Go places together with ${togetherName} — opens the Map`}
              onClick={() => void run(async () => {
                const result = await api.togetherActivity({ deviceSecret: secret, activity: "places", placeLabel: "places around town" });
                onGoPlace("map", "the Map");
                return `${result.narration} The Map is open — pick anywhere, and ${togetherName} comes with you.`;
              })}
              className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
              Go places together
              <span className="block text-sm font-normal text-[var(--dim)]">Any shop or place in town, together</span>
            </button>
            <button type="button" disabled={busy}
              aria-label={`Head off on your own, away from ${togetherName}`}
              onClick={() => void run(async () =>
                (await api.togetherActivity({ deviceSecret: secret, activity: "apart" })).narration)}
              className="min-h-12 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-left text-lg font-medium">
              Head off on my own
            </button>
          </div>
        </div>
      )}

      <h3 className="font-display mt-7 text-xl font-semibold">Send a gift</h3>
      <p className="mt-1 text-base text-[var(--dim)]">
        Pick who it is for, then a cute combo — or send your own customized gift basket with
        anything you put in it from your supplies closet. You can also fill a basket with
        anything in any store: tap Send a basket at the top of the store, pick the player, and
        put in as many things as you like. Every basket goes to their mailbox by their front
        door — You have mail, Check mailbox, Collect gift.
      </p>
      <label htmlFor="gift-to" className="mt-3 block text-lg font-medium">Send a gift to</label>
      <select
        id="gift-to"
        value={giftToId}
        onChange={(event) => setGiftToId(event.target.value)}
        className="mt-2 min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg"
      >
        <option value="">Pick a player</option>
        {others.map((home) => (
          <option key={home.id} value={home.id}>
            {home.username} — {home.homeLabel}, {home.username} lives here
          </option>
        ))}
      </select>
      <div className="mt-3 space-y-2">
        {GIFT_COMBOS.map((combo) => (
          <button key={combo.id} type="button" disabled={busy}
            aria-label={`Send the ${combo.label} — ${combo.hint}`}
            onClick={() => void run(async () => {
              if (!giftToId) throw new Error("Pick who the gift is for first, in the Send a gift to list above.");
              const bought = await api.buyGiftCombo({ combo: combo.id });
              const sent = await api.sendGift({
                deviceSecret: secret, toId: giftToId,
                title: bought.title, contents: bought.contents,
              });
              return `${bought.narration} ${sent.narration}`;
            })}
            className="min-h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-left text-lg font-medium">
            {combo.label}
            <span className="block text-sm font-normal text-[var(--dim)]">{combo.hint}</span>
          </button>
        ))}
        {storeBasketItems.length > 0 && (
          <button type="button" disabled={busy}
            aria-label={`Pay and send my store gift basket with ${storeBasketItems.map((i) => i.name).join(", ")} to the player picked above`}
            onClick={() => void run(async () => {
              const home = others.find((h) => h.id === giftToId);
              if (!home) throw new Error("Pick who the basket is for first, in the Send a gift to list above.");
              return sendStoreBasketTo(home);
            })}
            className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]">
            Send my store basket
            <span className="block text-sm font-normal opacity-90">
              In it: {storeBasketItems.map((i) => i.name).join(", ")} — to the player picked above
            </span>
          </button>
        )}
        <button type="button" disabled={busy}
          aria-label={`Send my customized gift basket${basketContents.length > 0 ? ` with ${basketContents.map((i) => i.name).join(", ")}` : " — it is empty right now"}`}
          onClick={() => void run(async () => {
            if (!giftToId) throw new Error("Pick who the gift is for first, in the Send a gift to list above.");
            if (basketContents.length === 0) {
              throw new Error("Your gift basket is empty. Open your supplies closet at home, grab a gift basket, and put anything you like in it — food, treats, clothing, cute things — then send it here.");
            }
            const sent = await api.sendGift({
              deviceSecret: secret, toId: giftToId,
              title: "customized gift basket",
              contents: basketContents.map((i) => ({
                name: i.name, type: i.type,
                category: i.category as never, color: i.color, priceCents: i.priceCents,
              })),
            });
            await api.emptyGiftBasket({ itemIds: basketContents.map((i) => i.id) });
            return sent.narration;
          })}
          className="min-h-12 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-medium text-[var(--on-accent)]">
          Send my customized gift basket
          <span className="block text-sm font-normal opacity-90">
            {basketContents.length > 0
              ? `In it now: ${basketContents.map((i) => i.name).join(", ")}`
              : "Empty — fill it in your supplies closet at home"}
          </span>
        </button>
      </div>

      <h3 className="font-display mt-7 text-xl font-semibold">Harbor Complex apartments</h3>
      {apartments.length === 0 ? (
        <p className="mt-2 text-base text-[var(--dim)]">No players in Harbor Complex yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">{apartments.map(renderHome)}</ul>
      )}
      <h3 className="font-display mt-7 text-xl font-semibold">Marina Bay houses</h3>
      {houses.length === 0 ? (
        <p className="mt-2 text-base text-[var(--dim)]">No players in Marina Bay houses yet.</p>
      ) : (
        <ul className="mt-3 space-y-3">{houses.map(renderHome)}</ul>
      )}
    </section>
  );
}

/** Same-area chime + door/gift announcements, wherever the player
 *  is. Polls gently (15 seconds, shared save served from memory,
 *  writes only on change) and only speaks when something is new. */
export function SocialAnnouncer({
  area,
  areaLabel,
  say,
}: {
  area: string;
  areaLabel: string;
  say: (text: string) => void;
}) {
  const secretRef = useRef("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();
  const sayRef = useRef(say);
  sayRef.current = say;
  const nearbyRef = useRef<Set<string> | null>(null);
  const visitsRef = useRef<Set<number> | null>(null);
  const giftsRef = useRef<Set<number> | null>(null);

  useEffect(() => {
    if (!area) return;
    void api.syncMyArea({ deviceSecret: secretRef.current, area, areaLabel }).catch(() => undefined);
    nearbyRef.current = null; // new area: announce who is already here once
  }, [area, areaLabel]);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      try {
        const [nearby, visits, gifts] = await Promise.all([
          api.listNearby({ deviceSecret: secretRef.current }),
          api.listDoorVisits({ deviceSecret: secretRef.current }),
          api.listGifts({ deviceSecret: secretRef.current }),
        ]);
        if (stopped) return;
        const nearbyIds = new Set(nearby.nearby.map((n) => n.id));
        if (nearbyRef.current === null) {
          nearbyRef.current = nearbyIds;
          if (nearby.nearby.length > 0) {
            await playChime();
            sayRef.current(
              `${nearby.nearby.map((n) => n.username).join(", ")} ${nearby.nearby.length === 1 ? "is" : "are"} in the same area as you${nearby.areaLabel ? ` — ${nearby.areaLabel}` : ""}.`,
            );
          }
        } else {
          for (const person of nearby.nearby) {
            if (!nearbyRef.current.has(person.id)) {
              await playChime();
              sayRef.current(`${person.username} is in the same area as you${nearby.areaLabel ? ` — ${nearby.areaLabel}` : ""}.`);
            }
          }
          nearbyRef.current = nearbyIds;
        }
        const visitIds = new Set(visits.pending.map((v) => v.id));
        if (visitsRef.current === null) {
          visitsRef.current = visitIds;
        } else {
          for (const visit of visits.pending) {
            if (!visitsRef.current.has(visit.id)) {
              if (visit.kind === "doorbell") await playDoorbell();
              else if (visit.kind === "knock") await playKnock();
              else await playChime();
              sayRef.current(
                visit.kind === "invite"
                  ? `${visit.fromUsername} invited you over${visit.homeLabel ? ` to ${visit.homeLabel}` : ""}. Open the Apartments tab to Accept or say Not now.`
                  : visit.kind === "doorbell"
                    ? `${visit.fromUsername} rang your doorbell. Open the Apartments tab to open the door or say not now.`
                    : `${visit.fromUsername} is knocking on your front door. Open the Apartments tab to open the door or say not now.`,
              );
            }
          }
          visitsRef.current = visitIds;
        }
        const giftIds = new Set(gifts.waiting.map((g) => g.id));
        if (giftsRef.current === null) {
          giftsRef.current = giftIds;
          if (gifts.waiting.length > 0) {
            await playChime();
            sayRef.current(
              `You have mail! In your mailbox by your front door: ${gifts.waiting.map((g) => `a ${g.title} from ${g.fromUsername}`).join("; ")}. Check your mailbox at home or in the Apartments tab, then tap Collect gift.`,
            );
          }
        } else {
          for (const gift of gifts.waiting) {
            if (!giftsRef.current.has(gift.id)) {
              await playChime();
              sayRef.current(`You have mail! A ${gift.title} from ${gift.fromUsername} is in your mailbox by your front door. Check your mailbox at home or in the Apartments tab, then tap Collect gift.`);
            }
          }
          giftsRef.current = giftIds;
        }
      } catch {
        // Phone still setting up, or offline; next check will land.
      }
    };
    const first = window.setTimeout(() => void check(), 10000);
    const timer = window.setInterval(() => void check(), 15000);
    return () => {
      stopped = true;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  return null;
}

/** Settings: real phone notifications + add to home screen. */
export function NotificationsPanel({ say }: { say: (text: string) => void }) {
  const [status, setStatus] = useState<string>("");
  const secretRef = useRef("");
  if (!secretRef.current) secretRef.current = phoneDeviceSecret();

  const enable = async () => {
    try {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        const text =
          "This browser cannot do real phone notifications yet. On iPhone: open Marina Coast in Safari, tap Share, tap Add to Home Screen, then open Marina Coast from your home screen and turn notifications on here. Texts and calls will buzz your actual phone.";
        setStatus(text);
        say(text);
        return;
      }
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        const text =
          "Notifications were not allowed. On iPhone, open Marina Coast from your home screen, then Settings, Notifications, Marina Coast, and allow them. Then tap Turn on real phone notifications again.";
        setStatus(text);
        say(text);
        return;
      }
      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const { publicKey } = await api.getPushKey({ deviceSecret: secretRef.current });
      const keyBytes = Uint8Array.from(
        atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")),
        (c) => c.charCodeAt(0),
      );
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyBytes.buffer as ArrayBuffer,
      });
      const json = subscription.toJSON() as {
        endpoint?: string;
        keys?: { p256dh?: string; auth?: string };
      };
      if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
        throw new Error("The phone did not give a notification address. Try again.");
      }
      const result = await api.registerPush({
        deviceSecret: secretRef.current,
        endpoint: json.endpoint,
        p256dh: json.keys.p256dh,
        auth: json.keys.auth,
      });
      setStatus(result.narration);
      say(result.narration);
    } catch (err) {
      const text = `That didn't work: ${err instanceof Error ? err.message : "Something went wrong."} On iPhone, Marina Coast must be added to your home screen first: Safari, Share, Add to Home Screen, then open it from there.`;
      setStatus(text);
      say(text);
    }
  };

  return (
    <div className="mt-6 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <h3 className="font-display text-xl font-semibold">Real phone notifications</h3>
      <p className="mt-1 text-base leading-relaxed">
        Get a buzz on your actual phone when someone texts you, calls you, knocks on your door,
        invites you over, or sends you a gift — even with the game closed. First add Marina Coast
        to your home screen: in Safari tap Share, then Add to Home Screen, then open Marina Coast
        from your home screen. Then tap the button below and allow notifications. Your phone picks
        the sound itself — a web game cannot choose a custom ringtone.
      </p>
      <button
        type="button"
        aria-label="Turn on real phone notifications for Marina Coast texts and calls"
        onClick={() => void enable()}
        className="mt-3 min-h-14 w-full rounded-xl bg-[var(--accent)] px-4 py-3 text-left text-lg font-semibold text-[var(--on-accent)]"
      >
        Turn on real phone notifications
        <span className="block text-sm font-normal opacity-90">
          Texts, calls, knocks, invites, and gifts buzz this phone
        </span>
      </button>
      {status && <p className="mt-2 text-base">{status}</p>}
    </div>
  );
}
