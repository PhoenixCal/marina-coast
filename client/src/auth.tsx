// Username + PIN gate for standalone hosting. This is the ONLY new screen;
// once logged in, the game itself (App.tsx) is unchanged. VoiceOver rules
// match the game: plain labels, stable order, one polite live region for
// status, no polling, no background re-renders, big tap targets.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { unlockAudio } from "./sounds";

interface Me {
  username: string | null;
  isCreator: boolean;
}

async function authFetch(path: string, body?: unknown): Promise<Me> {
  const res = await fetch(path, {
    method: body === undefined ? "GET" : "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as
    | (Me & { error?: string })
    | null;
  if (!res.ok) throw new Error(data?.error ?? "Something went wrong. Please try again.");
  return { username: data?.username ?? null, isCreator: data?.isCreator ?? false };
}

export function AuthGate({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null); // null = still checking once
  const [mode, setMode] = useState<"login" | "register">("login");
  const [username, setUsername] = useState("");
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // Music and sounds start with the first tap anywhere — including
  // the Log in tap itself — so the game is already sounding when it
  // opens instead of silent until some later tap.
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener("pointerdown", unlock);
    window.addEventListener("touchend", unlock);
    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("touchend", unlock);
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    // Stay signed in: only show the log-in screen when the server
    // definitely says nobody is signed in. If the town is still waking
    // up (free hosting can take a minute) or the connection hiccups,
    // keep checking instead of looking logged out.
    const check = async () => {
      for (let attempt = 0; attempt < 30 && !cancelled; attempt++) {
        try {
          const result = await authFetch("/api/me");
          if (!cancelled) setMe(result);
          return;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 2000));
        }
      }
      if (!cancelled) setMe({ username: null, isCreator: false });
    };
    void check();
    return () => {
      cancelled = true;
    };
  }, []);

  if (me === null) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 text-[var(--text)]">
        <p className="text-lg">Opening Marina Coast…</p>
      </main>
    );
  }

  if (me.username) {
    return (
      <>
        {children}
        <footer className="mx-auto max-w-3xl px-4 pb-10 pt-2 text-[var(--text)]">
          <p className="text-base">
            Logged in as {me.username}
            {me.isCreator ? " · Creator badge." : "."}{" "}
            You stay signed in on this device. Your town saves itself as you play, and everything in Marina Coast is open 24 hours.
          </p>
          <button
            type="button"
            className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-lg font-semibold"
            onClick={async () => {
              await fetch("/api/logout", { method: "POST", credentials: "same-origin" }).catch(
                () => undefined,
              );
              window.location.reload();
            }}
          >
            Log out
          </button>
        </footer>
      </>
    );
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    unlockAudio();
    if (busy) return;
    if (!username.trim()) {
      setStatus("Type your username first.");
      return;
    }
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setStatus("Your PIN must be 4 to 8 numbers.");
      return;
    }
    setBusy(true);
    setStatus(mode === "register" ? "Creating your account…" : "Logging you in…");
    try {
      const result = await authFetch(mode === "register" ? "/api/register" : "/api/login", {
        username: username.trim(),
        pin: pin.trim(),
      });
      setStatus(`Welcome to Marina Coast, ${result.username}.`);
      setMe(result);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-xl px-4 py-10 text-[var(--text)]">
      <h1 className="font-display text-4xl font-bold">Marina Coast</h1>
      <p className="mt-2 text-lg font-medium">Created by Selena.</p>
      <p className="mt-3 text-lg">
        An inclusive beach-town life-sim, playable by blind and sighted people. Everything in town
        is open 24 hours. Log in with your username and PIN, and your own town — your home, money,
        pets, job, and things — will be right where you left it.
      </p>
      <p className="mt-3 text-lg">
        New here? Choose Create account, pick a kind, clean username and a PIN of 4 to 8 numbers,
        then pick your character and move in. Remember your PIN — it is how you get back into
        your town. Marina Coast rules: be kind to each other, no bullying, harassment, or hate,
        no sexual content or asking personal info, no cheating or scamming, and keep Public Chat
        friendly for everyone.
      </p>

      <section aria-labelledby="walkthrough-heading" className="mt-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-5">
        <h2 id="walkthrough-heading" className="font-display text-2xl font-semibold">
          Quick walkthrough — read this first
        </h2>
        <p className="mt-2 text-lg leading-relaxed">
          The gist: Marina Coast is a cozy beach-town life-sim you play by ear. You move into your
          own apartment, get a job, earn money, shop, cook, adopt pets or children, make friends,
          and work toward a beach house. Everything is buttons and words, everything in town is
          open 24 hours, and your town saves itself as you play. You stay signed in on this device.
        </p>
        <ol className="mt-4 list-decimal space-y-3 pl-6 text-lg leading-relaxed">
          <li>
            <strong>Volume first — this matters most.</strong> Marina Coast has music, beach waves,
            a talking mirror, and sound effects, and every one of them has its own volume. If
            anything is too loud or too quiet, you can change it. Nothing is stuck.
          </li>
          <li>
            <strong>Settings is at the top of the game.</strong> After you log in, tap the Settings
            tab. There you can turn background music on or off and set Music loudness, Sound
            volume, Waves loudness, and Mirror loudness — each one separate, each saved on this device.
          </li>
          <li>
            <strong>Use the quieter and louder buttons.</strong> In Settings, every loudness has
            minus and plus buttons — for example Music quieter and Music louder — and you hear the
            new level right away. There is also a Test sound button to check your sound works.
          </li>
          <li>
            <strong>Talking never fights the music.</strong> Announcements wait for sounds to
            finish, and during phone calls and voice chat the music and waves duck down
            quiet so you can hear real voices, then come back when you finish.
          </li>
          <li>
            <strong>Getting around:</strong> the Front door button at the top walks you outside,
            then the Map tab opens Auto Walk to every place — shops,
            the beach, the Adoption Center — and Walk step-by-step, right next to Map, walks you
            there one step at a time. The talking mirror at home tells you honestly how your
            outfit looks, naming exactly what you are wearing.
          </li>
          <li>
            <strong>Money and quests:</strong> you start with money and a basic one-bedroom
            apartment. The Quests tab at the top pays you — starter quests plus three small
            quests every day — and
            jobs pay per shift, so the beach houses are a goal you can really reach.
          </li>
          <li>
            <strong>Your home, your way:</strong> the Remodel Home tab at the top has paints,
            flooring, countertops, furniture moving, and room renaming — turn a bedroom into a
            nursery or another living room. Groceries come home to your kitchen; tap Place to put
            each one in the pantry, kitchen cabinets, or fridge, then cook freely or follow
            step-by-step recipes by the stove. Starter cookware is already in your cabinets.
            Apartments have a balcony storage unit, beach houses have a garage, and stored things
            can be resold for money.
          </li>
          <li>
            <strong>Family and friends:</strong> adopt infants, toddlers, pre-teens, or teens at
            the Adoption Center, give kids 12 and older an allowance, let kids play with friends'
            kids at the park or beach, and use Friends, Phone, and Public Chat at the top to talk
            with real players.
          </li>
        </ol>
        <p className="mt-4 text-lg leading-relaxed">
          Remember: if the sound is ever wrong for your ears, Settings at the top fixes it —
          music, waves, mirror, and effects each have their own volume, and your choices
          are saved. Now log in or create your account below.
        </p>
      </section>

      <div className="mt-6 flex gap-3" role="group" aria-label="Log in or create account">
        <button
          type="button"
          aria-pressed={mode === "login"}
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-lg font-semibold"
          onClick={() => setMode("login")}
        >
          Log in
        </button>
        <button
          type="button"
          aria-pressed={mode === "register"}
          className="flex-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-5 py-3 text-lg font-semibold"
          onClick={() => setMode("register")}
        >
          Create account
        </button>
      </div>

      <form onSubmit={submit} className="mt-6">
        <label htmlFor="marina-username" className="block text-lg font-semibold">
          Username
        </label>
        <input
          id="marina-username"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoCapitalize="none"
          maxLength={30}
        />
        <label htmlFor="marina-pin" className="mt-5 block text-lg font-semibold">
          PIN (4 to 8 numbers)
        </label>
        <input
          id="marina-pin"
          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
          autoComplete={mode === "register" ? "new-password" : "current-password"}
          inputMode="numeric"
          type="password"
          maxLength={8}
        />
        <button
          type="submit"
          disabled={busy}
          className="mt-6 w-full rounded-xl bg-[var(--accent)] px-5 py-4 text-xl font-bold text-[var(--on-accent)]"
        >
          {mode === "register" ? "Create my account and enter Marina Coast" : "Log in and enter Marina Coast"}
        </button>
      </form>
      <p aria-live="polite" className="mt-4 min-h-7 text-lg">
        {status}
      </p>
    </main>
  );
}
