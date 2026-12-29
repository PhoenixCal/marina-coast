// Username + PIN gate for standalone hosting. This is the ONLY new screen;
// once logged in, the game itself (App.tsx) is unchanged. VoiceOver rules
// match the game: plain labels, stable order, one polite live region for
// status, no polling, no background re-renders, big tap targets.

import { useEffect, useState, type FormEvent, type ReactNode } from "react";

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
        New here? Choose Create account, pick a username and a PIN of 4 to 8 numbers, then pick
        your character and move in. Remember your PIN — it is how you get back into your town.
      </p>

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
