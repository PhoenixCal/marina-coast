// Marina Coast standalone server (GitHub + Render + Neon).
//
// - Serves the built client (dist-client/) including all picked sound,
//   music, and wave audio, with HTTP Range support (iPhone Safari needs
//   range requests to play audio) and long-lived caching for hashed assets.
// - Username + PIN accounts. Each account's save is its own isolated copy
//   of the exact game database (see game-db.ts), stored in Postgres via
//   the DATABASE_URL environment variable. No secrets in code or git:
//   DATABASE_URL and CREATOR_USERNAME come from the host's env settings.
// - Friends / Phone / Public Chat are shared by every player, so the
//   phone actions run against ONE shared database (also in Postgres,
//   locked per call), while each player's town save stays separate.
//   Every phone profile is bound server-side to its signed-in account:
//   nobody can take another player's username, and the creator
//   username (CREATOR_USERNAME, live value Phoenix — already
//   registered) can only ever belong to that account.
// - There is NO creator claim anywhere in the game: no checkbox, no
//   button, no sign-in option. The CREATOR_USERNAME account alone is
//   marked creator (Creator badge) with its guaranteed home, applied
//   silently by this server; nothing in the game advertises it.
//   Everyone else starts in a basic one-bedroom apartment, exactly as
//   in the game, and any creator mark from an older version on a
//   non-creator account is removed.
// - Places are open 24 hours (the game has no closed-hours blocking);
//   days still pass as usual. Nothing here polls or re-renders: the client
//   only talks to the server when the player taps something.
//
// Local development without Postgres: if DATABASE_URL is not set, accounts
// are kept in ./data/accounts.json on this machine only, so the game can be
// tried with `npm run build && npm start`. Production MUST set DATABASE_URL
// (Render's free disk is wiped on restart; Neon Postgres is the real save).

import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync, gunzipSync } from "node:zlib";
import pg from "pg";
import { eq } from "drizzle-orm";
import { Actions } from "./actions";
import { openPlayerGameDb } from "./game-db";
import * as schema from "./schema";
import type { Ctx } from "./sdk-shim";
import { isInappropriateUsername, INAPPROPRIATE_USERNAME_MESSAGE } from "./username-filter";

const PORT = Number(process.env.PORT ?? 3000);
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const CREATOR_USERNAME = (process.env.CREATOR_USERNAME ?? "").trim().toLowerCase();
const SESSION_COOKIE = "marina_session";
// Stay signed in: the longest cookie browsers reliably keep (400 days),
// renewed on every visit/action below, so an active player never reaches
// expiry and is never logged out. There is no login lockout.
const SESSION_DAYS = 400;

const here = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIR = process.env.CLIENT_DIR ?? path.resolve(here, "../dist-client");

// ---------------------------------------------------------------- accounts

interface Account {
  id: number;
  username: string;
  pinHash: string;
  gameDb: Buffer | null;
}

interface Store {
  init(): Promise<void>;
  createAccount(username: string, pinHash: string): Promise<Account | null>; // null = name taken
  accountByUsername(usernameLower: string): Promise<Account | null>;
  createSession(accountId: number, tokenHash: string, expiresAt: Date): Promise<void>;
  accountBySession(tokenHash: string): Promise<Account | null>;
  deleteSession(tokenHash: string): Promise<void>;
  refreshSession(tokenHash: string, expiresAt: Date): Promise<void>;
  /** Run fn against the player's save under lock; persist what it returns. */
  withPlayerSave<T>(
    accountId: number,
    fn: (account: Account) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T>;
  /** Run fn against the ONE shared Friends/Phone/Public Chat database
   *  under lock; persist what it returns. */
  withSharedSave<T>(
    fn: (shared: Buffer | null) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T>;
}

// Save blobs are gzipped (magic prefix; old raw blobs still read) and
// cached in this server's memory. Neon Free quota lesson (2026-12-28):
// every 3-second phone poll used to download + re-upload the whole
// shared SQLite blob (and the account blob via the session lookup),
// burning Neon's 5 GB/month public-transfer quota in one evening and
// suspending the database. Now polls are served from memory, Postgres
// is written only when a save actually changes, and a changed save is
// ~10x smaller on the wire. Render free runs one instance, so the
// in-memory cache is authoritative between writes; a failed write
// marks the save dirty and is retried on the next call.
const PACK_MAGIC = Buffer.from("MCgz1");
const packSave = (save: Buffer): Buffer =>
  Buffer.concat([PACK_MAGIC, gzipSync(save, { level: 9 })]);
const unpackSave = (stored: Buffer | null): Buffer | null => {
  if (!stored || stored.length === 0) return null;
  if (stored.subarray(0, PACK_MAGIC.length).equals(PACK_MAGIC)) {
    return gunzipSync(stored.subarray(PACK_MAGIC.length));
  }
  return stored; // pre-compression raw SQLite blob
};

class PgStore implements Store {
  private pool: pg.Pool;
  private ready: Promise<void> | null = null;
  private sharedCache: Buffer | null | undefined = undefined;
  private sharedDirty = false;
  private playerCache = new Map<number, Buffer | null>();
  private playerDirty = new Set<number>();
  private queue: Promise<unknown> = Promise.resolve();
  constructor(url: string) {
    const isLocal = /@(localhost|127\.0\.0\.1)/.test(url);
    this.pool = new pg.Pool({
      connectionString: url,
      max: 5,
      connectionTimeoutMillis: 5000,
      query_timeout: 15000,
      idleTimeoutMillis: 30000,
      ssl: isLocal || url.includes("sslmode=disable")
        ? undefined
        : { rejectUnauthorized: false },
    });
    this.pool.on("error", (err) => console.error("postgres pool error:", err.message));
  }
  /** Resilient init: never blocks server startup (a suspended/quota-
   *  exceeded database must not stop deploys or the static game from
   *  serving). Retries in the background until Postgres answers. */
  async init() {
    if (!this.ready) {
      this.ready = (async () => {
        for (let attempt = 1; ; attempt += 1) {
          try {
            await this.pool.query(`
              CREATE TABLE IF NOT EXISTS marina_accounts (
                id SERIAL PRIMARY KEY,
                username TEXT NOT NULL,
                username_lower TEXT NOT NULL UNIQUE,
                pin_hash TEXT NOT NULL,
                game_db BYTEA,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
              );
              CREATE TABLE IF NOT EXISTS marina_sessions (
                token_hash TEXT PRIMARY KEY,
                account_id INTEGER NOT NULL REFERENCES marina_accounts(id) ON DELETE CASCADE,
                expires_at TIMESTAMPTZ NOT NULL
              );
              CREATE TABLE IF NOT EXISTS marina_shared (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                game_db BYTEA,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
              );
              INSERT INTO marina_shared (id) VALUES (1) ON CONFLICT (id) DO NOTHING;
            `);
            console.log("Postgres saves connected.");
            return;
          } catch (err) {
            console.error(
              `Postgres init attempt ${attempt} failed (game still serves; saves retry):`,
              err instanceof Error ? err.message : err,
            );
            await new Promise((r) => setTimeout(r, Math.min(60000, attempt * 5000)));
          }
        }
      })();
    }
    // Do not await forever at startup; callers that need the DB await
    // ensureReady() with their own request failing plainly meanwhile.
    void this.ready;
  }
  private async ensureReady(): Promise<void> {
    await this.init();
    await Promise.race([
      this.ready!,
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("Saves database is waking up — give it a minute and try again.")), 8000),
      ),
    ]);
  }
  private lock<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }
  private row(r: Record<string, unknown>): Account {
    return {
      id: r.id as number,
      username: r.username as string,
      pinHash: r.pin_hash as string,
      gameDb: unpackSave((r.game_db as Buffer | null) ?? null),
    };
  }
  async createAccount(username: string, pinHash: string) {
    await this.ensureReady();
    const res = await this.pool.query(
      `INSERT INTO marina_accounts (username, username_lower, pin_hash)
       VALUES ($1, $2, $3) ON CONFLICT (username_lower) DO NOTHING
       RETURNING id, username, pin_hash`,
      [username, username.toLowerCase(), pinHash],
    );
    return res.rows[0] ? { ...this.row(res.rows[0]), gameDb: null } : null;
  }
  async accountByUsername(usernameLower: string) {
    await this.ensureReady();
    // Never select game_db here: login/session checks run constantly
    // and the blob download was burning the transfer quota.
    const res = await this.pool.query(
      "SELECT id, username, pin_hash FROM marina_accounts WHERE username_lower = $1",
      [usernameLower],
    );
    return res.rows[0] ? { ...this.row(res.rows[0]), gameDb: null } : null;
  }
  async createSession(accountId: number, tokenHash: string, expiresAt: Date) {
    await this.ensureReady();
    await this.pool.query(
      "INSERT INTO marina_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)",
      [tokenHash, accountId, expiresAt],
    );
  }
  async accountBySession(tokenHash: string) {
    await this.ensureReady();
    const res = await this.pool.query(
      `SELECT a.id, a.username, a.pin_hash
       FROM marina_sessions s JOIN marina_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    return res.rows[0] ? { ...this.row(res.rows[0]), gameDb: null } : null;
  }
  async deleteSession(tokenHash: string) {
    await this.ensureReady();
    await this.pool.query("DELETE FROM marina_sessions WHERE token_hash = $1", [tokenHash]);
  }
  async refreshSession(tokenHash: string, expiresAt: Date) {
    await this.ensureReady();
    await this.pool.query(
      "UPDATE marina_sessions SET expires_at = $2 WHERE token_hash = $1",
      [tokenHash, expiresAt],
    );
  }
  private async flushPlayer(accountId: number): Promise<void> {
    if (!this.playerDirty.has(accountId)) return;
    const save = this.playerCache.get(accountId);
    if (!save) { this.playerDirty.delete(accountId); return; }
    await this.pool.query(
      "UPDATE marina_accounts SET game_db = $2, updated_at = now() WHERE id = $1",
      [accountId, packSave(save)],
    );
    this.playerDirty.delete(accountId);
  }
  private async flushShared(): Promise<void> {
    if (!this.sharedDirty || !this.sharedCache) return;
    await this.pool.query(
      `INSERT INTO marina_shared (id, game_db, updated_at) VALUES (1, $1, now())
       ON CONFLICT (id) DO UPDATE SET game_db = EXCLUDED.game_db, updated_at = now()`,
      [packSave(this.sharedCache)],
    );
    this.sharedDirty = false;
  }
  async withPlayerSave<T>(
    accountId: number,
    fn: (account: Account) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T> {
    return this.lock(async () => {
      await this.ensureReady();
      await this.flushPlayer(accountId).catch(() => undefined);
      let account: Account;
      if (this.playerCache.has(accountId)) {
        const res = await this.pool.query(
          "SELECT id, username, pin_hash FROM marina_accounts WHERE id = $1",
          [accountId],
        );
        if (!res.rows[0]) throw new Error("Account not found. Please log in again.");
        account = { ...this.row(res.rows[0]), gameDb: this.playerCache.get(accountId) ?? null };
      } else {
        const res = await this.pool.query(
          "SELECT id, username, pin_hash, game_db FROM marina_accounts WHERE id = $1",
          [accountId],
        );
        if (!res.rows[0]) throw new Error("Account not found. Please log in again.");
        account = this.row(res.rows[0]);
        this.playerCache.set(accountId, account.gameDb);
      }
      const { result, save } = await fn(account);
      const before = this.playerCache.get(accountId) ?? null;
      if (!before || !before.equals(save)) {
        this.playerCache.set(accountId, save);
        this.playerDirty.add(accountId);
        await this.flushPlayer(accountId).catch((err) =>
          console.error("player save write failed (kept in memory, will retry):", err instanceof Error ? err.message : err),
        );
      }
      return result;
    });
  }
  async withSharedSave<T>(
    fn: (shared: Buffer | null) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T> {
    return this.lock(async () => {
      await this.ensureReady();
      await this.flushShared().catch(() => undefined);
      if (this.sharedCache === undefined) {
        const res = await this.pool.query(
          "SELECT game_db FROM marina_shared WHERE id = 1",
        );
        this.sharedCache = unpackSave(
          (res.rows[0]?.game_db as Buffer | null) ?? null,
        );
      }
      const { result, save } = await fn(this.sharedCache);
      if (!this.sharedCache || !this.sharedCache.equals(save)) {
        this.sharedCache = save;
        this.sharedDirty = true;
        await this.flushShared().catch((err) =>
          console.error("shared save write failed (kept in memory, will retry):", err instanceof Error ? err.message : err),
        );
      }
      return result;
    });
  }
}

// Dev-only fallback (no DATABASE_URL): a JSON file on this machine.
class FileStore implements Store {
  private file = path.resolve(process.cwd(), "data/accounts.json");
  private data: {
    nextId: number;
    accounts: (Omit<Account, "gameDb"> & { gameDb: string | null })[];
    sessions: { tokenHash: string; accountId: number; expiresAt: string }[];
    sharedDb?: string | null;
  } = { nextId: 1, accounts: [], sessions: [], sharedDb: null };
  private queue: Promise<unknown> = Promise.resolve();

  async init() {
    try {
      this.data = JSON.parse(await readFile(this.file, "utf8"));
    } catch {
      /* first run */
    }
    console.warn(
      "DATABASE_URL is not set — using local data/accounts.json (development only). " +
        "Set DATABASE_URL to your Neon Postgres URL for real saves.",
    );
  }
  private locked<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.queue.then(fn, fn);
    this.queue = run.catch(() => undefined);
    return run;
  }
  private async persist() {
    await mkdir(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    await writeFile(tmp, JSON.stringify(this.data));
    await rename(tmp, this.file);
  }
  private toAccount(a: (typeof this.data.accounts)[number]): Account {
    return { ...a, gameDb: a.gameDb ? Buffer.from(a.gameDb, "base64") : null };
  }
  async createAccount(username: string, pinHash: string) {
    return this.locked(async () => {
      if (this.data.accounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
        return null;
      }
      const account = { id: this.data.nextId++, username, pinHash, gameDb: null };
      this.data.accounts.push(account);
      await this.persist();
      return this.toAccount(account);
    });
  }
  async accountByUsername(usernameLower: string) {
    const a = this.data.accounts.find((x) => x.username.toLowerCase() === usernameLower);
    return a ? this.toAccount(a) : null;
  }
  async createSession(accountId: number, tokenHash: string, expiresAt: Date) {
    return this.locked(async () => {
      this.data.sessions.push({ tokenHash, accountId, expiresAt: expiresAt.toISOString() });
      await this.persist();
    });
  }
  async accountBySession(tokenHash: string) {
    const s = this.data.sessions.find(
      (x) => x.tokenHash === tokenHash && new Date(x.expiresAt) > new Date(),
    );
    const a = s && this.data.accounts.find((x) => x.id === s.accountId);
    return a ? this.toAccount(a) : null;
  }
  async deleteSession(tokenHash: string) {
    return this.locked(async () => {
      this.data.sessions = this.data.sessions.filter((x) => x.tokenHash !== tokenHash);
      await this.persist();
    });
  }
  async refreshSession(tokenHash: string, expiresAt: Date) {
    return this.locked(async () => {
      const session = this.data.sessions.find((x) => x.tokenHash === tokenHash);
      if (session) {
        session.expiresAt = expiresAt.toISOString();
        await this.persist();
      }
    });
  }
  async withPlayerSave<T>(
    accountId: number,
    fn: (account: Account) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T> {
    return this.locked(async () => {
      const stored = this.data.accounts.find((x) => x.id === accountId);
      if (!stored) throw new Error("Account not found. Please log in again.");
      const { result, save } = await fn(this.toAccount(stored));
      stored.gameDb = save.toString("base64");
      await this.persist();
      return result;
    });
  }
  async withSharedSave<T>(
    fn: (shared: Buffer | null) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T> {
    return this.locked(async () => {
      const shared = this.data.sharedDb
        ? Buffer.from(this.data.sharedDb, "base64")
        : null;
      const { result, save } = await fn(shared);
      this.data.sharedDb = save.toString("base64");
      await this.persist();
      return result;
    });
  }
}

const store: Store = DATABASE_URL ? new PgStore(DATABASE_URL) : new FileStore();

// ------------------------------------------------------------------- auth

function hashPin(pin: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(pin, salt, 64);
  return `${salt.toString("base64")}:${hash.toString("base64")}`;
}
function pinMatches(pin: string, stored: string): boolean {
  const [saltB64, hashB64] = stored.split(":");
  if (!saltB64 || !hashB64) return false;
  const expected = Buffer.from(hashB64, "base64");
  const actual = scryptSync(pin, Buffer.from(saltB64, "base64"), expected.length);
  return timingSafeEqual(actual, expected);
}
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

function sessionToken(req: IncomingMessage): string | null {
  const cookie = req.headers.cookie ?? "";
  for (const part of cookie.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

async function currentAccount(req: IncomingMessage): Promise<Account | null> {
  const token = sessionToken(req);
  return token ? store.accountBySession(tokenHash(token)) : null;
}

function sessionCookie(req: IncomingMessage, token: string, expires: Date): string {
  const proto = String(req.headers["x-forwarded-proto"] ?? "").split(",")[0]!.trim();
  const secure = proto === "https" ? "; Secure" : "";
  return (
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; ` +
    `Max-Age=${SESSION_DAYS * 24 * 60 * 60}; Expires=${expires.toUTCString()}${secure}`
  );
}

async function startSession(req: IncomingMessage, res: ServerResponse, accountId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await store.createSession(accountId, tokenHash(token), expires);
  res.setHeader("set-cookie", sessionCookie(req, token, expires));
}

/** Rolling stay-signed-in: every authenticated visit pushes the session
 *  (database row + cookie) another SESSION_DAYS out, so players who keep
 *  playing are never logged out. Existing sessions (Phoenix included)
 *  are extended in place — no re-login, saves untouched. */
const lastRenewed = new Map<string, number>();
async function renewSession(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const token = sessionToken(req);
  if (!token) return;
  // Throttle: rolling renewal needs one DB write a day, not one per
  // 3-second phone poll (quota lesson above).
  const key = tokenHash(token);
  if (Date.now() - (lastRenewed.get(key) ?? 0) < 12 * 60 * 60 * 1000) return;
  lastRenewed.set(key, Date.now());
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await store.refreshSession(key, expires).catch(() => undefined);
  if (!res.headersSent) res.setHeader("set-cookie", sessionCookie(req, token, expires));
}

// No login lockout: players are never locked out for trying. (PINs are
// still scrypt-hashed and checked server-side; a wrong PIN just fails.)

// ------------------------------------------------------------------ http

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const text = JSON.stringify(body);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(text);
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > 64 * 1024) throw new Error("That request was too big.");
    chunks.push(chunk as Buffer);
  }
  const text = Buffer.concat(chunks).toString("utf8");
  if (!text) return {};
  const parsed: unknown = JSON.parse(text);
  if (!parsed || typeof parsed !== "object") throw new Error("Bad request.");
  return parsed as Record<string, unknown>;
}

function cleanUsername(value: unknown, forRegister = false): string {
  const username = typeof value === "string" ? value.trim() : "";
  if (username.length < 2 || username.length > 30 || /[\u0000-\u001f<>]/.test(username)) {
    throw new Error("Pick a username between 2 and 30 characters.");
  }
  // New usernames must be clean (Selena, 2026-12-28). Logging in is
  // never gated by this, so an existing account can always get in.
  if (forRegister && isInappropriateUsername(username)) {
    throw new Error(INAPPROPRIATE_USERNAME_MESSAGE);
  }
  return username;
}
function cleanPin(value: unknown): string {
  const pin = typeof value === "string" ? value.trim() : "";
  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error("Your PIN must be 4 to 8 numbers. Remember it — it is how you get back into your town.");
  }
  return pin;
}

const isCreatorAccount = (account: Account) =>
  CREATOR_USERNAME !== "" && account.username.toLowerCase() === CREATOR_USERNAME;

// Friends / Phone / Public Chat actions run against the ONE shared
// database so every player sees every other player. All other actions
// run against the signed-in player's own private town save.
const PHONE_ACTIONS = new Set([
  "phoneRegister", "phoneSync", "sendFriendRequest", "respondFriendRequest",
  "sendText", "getTexts", "startCall", "respondCall", "addToCall", "postPublicChat",
  "postSignal", "moderatePlayer", "reportMessage",
  // Apartments / door visits / invites / together / nearby / gifts /
  // real phone notifications: shared by every player too.
  "syncMyHome", "listHomes", "knockOnDoor", "inviteToHome",
  "listDoorVisits", "respondDoorVisit", "togetherActivity",
  "syncMyArea", "listNearby", "sendGift", "listGifts", "collectGift",
  "getPushKey", "registerPush", "syncChildPresence", "listChildPresence",
  "listPublicTank", "addPublicTank", "takePublicTank",
]);

// A phone profile belongs to its account, not to a device: the secret
// the game sends is replaced server-side with a stable per-account
// secret, so logging in on another phone keeps the same Friends
// identity and nobody can impersonate another player (or the creator)
// by copying a device secret or typing their username.
const accountPhoneSecret = (account: Account) =>
  `marina-account-${account.id}-${createHash("sha256")
    .update(`${account.id}:${account.username.toLowerCase()}`)
    .digest("hex")}`;

/** Make sure this account appears in Friends / Phone / Public Chat
 *  under its own username. Called on register/login; the game also
 *  registers on load, so a failure here never blocks logging in. */
async function ensurePhoneProfile(account: Account): Promise<void> {
  const creator = isCreatorAccount(account);
  await store.withSharedSave(async (shared) => {
    const game = openPlayerGameDb(shared);
    try {
      const ctx: Ctx = {
        db: () => game.db as never,
        invalidateQueries: () => undefined,
      };
      await Actions.phoneRegister.handler(ctx, {
        deviceSecret: accountPhoneSecret(account),
        // The creator registers under the creator username explicitly;
        // everyone else under their account username. Automatic setup
        // in phone.ts never hands the creator username to anyone else.
        ...(creator
          ? { username: account.username }
          : { suggestedUsername: account.username }),
      });
      return { result: undefined, save: game.serialize() };
    } finally {
      game.close();
    }
  });
}

/** The creator's guaranteed home, applied silently by the server for
 *  the CREATOR_USERNAME account only — there is no claim in the game,
 *  and nothing advertises it. Preserves all other progress. */
async function grantCreatorHome(
  game: ReturnType<typeof openPlayerGameDb>,
): Promise<void> {
  const [player] = await game.db.select().from(schema.player).limit(1);
  if (!player || player.isCreator === 1) return;
  await game.db
    .update(schema.player)
    .set({
      isCreator: 1,
      homeKind: "house",
      houseNumber: 19,
      houseBedrooms: 4,
      houseHasAquarium: 1,
      houseHasPorch: 1,
      petFriendly: 1,
      hasAquarium: 1,
    })
    .where(eq(schema.player.id, player.id));
  await game.db
    .insert(schema.ownedHouses)
    .values({
      houseNumber: 19,
      bedrooms: 4,
      hasAquarium: 1,
      hasPorch: 1,
      priceCents: 3450000,
      loanCents: 0,
    })
    .onConflictDoNothing();
}

/** A creator mark left by an older version on a non-creator account
 *  (the removed claim checkbox) is taken off, so only the registered
 *  creator account ever shows the Creator badge. Home and progress
 *  are otherwise untouched. */
async function removeStrayCreatorMark(
  game: ReturnType<typeof openPlayerGameDb>,
): Promise<void> {
  const [player] = await game.db.select().from(schema.player).limit(1);
  if (!player || player.isCreator !== 1) return;
  await game.db
    .update(schema.player)
    .set({ isCreator: 0 })
    .where(eq(schema.player.id, player.id));
}

/** Private one-time restore grant (Creator approved, 2026-12-30) for
 *  one account that could not recover its old save. The account is
 *  matched by hash so no name appears in code or git, it is never
 *  announced in update notes or in game, and the flag in the
 *  player's own save makes it pay exactly once. */
const PRIVATE_RESTORE_ACCOUNT_HASH =
  "e2d829e14b32623a0d2f0c69f5764f513fa052e04a2252e6c8bce24dd356d84d";
const PRIVATE_RESTORE_CENTS = 200000;
async function grantPrivateRestore(
  account: Account,
  game: ReturnType<typeof openPlayerGameDb>,
): Promise<void> {
  const hash = createHash("sha256")
    .update(account.username.trim().toLowerCase())
    .digest("hex");
  if (hash !== PRIVATE_RESTORE_ACCOUNT_HASH) return;
  const [player] = await game.db.select().from(schema.player).limit(1);
  if (!player || player.privateRestoreGrantDone === 1) return;
  await game.db
    .update(schema.player)
    .set({
      moneyCents: player.moneyCents + PRIVATE_RESTORE_CENTS,
      privateRestoreGrantDone: 1,
    })
    .where(eq(schema.player.id, player.id));
}

async function handleAction(req: IncomingMessage, res: ServerResponse) {
  const account = await currentAccount(req);
  if (!account) return sendJson(res, 401, { error: "Please log in first." });
  await renewSession(req, res);
  const body = await readJson(req);
  const actionName = typeof body.action === "string" ? body.action : "";
  const action = (Actions as Record<string, (typeof Actions)[keyof typeof Actions]>)[actionName];
  if (!action) return sendJson(res, 404, { error: "That action does not exist." });

  const parsed = action.request.safeParse(body.args ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return sendJson(res, 400, {
      error: issue ? `${issue.path.join(".")}: ${issue.message}` : "Bad request.",
    });
  }
  const args = parsed.data as Record<string, unknown>;
  const creator = isCreatorAccount(account);

  // Creator claim is locked and removed: there is no checkbox, button,
  // or sign-in option for it, and no action a regular player can call
  // to become the creator. (claimCreatorApartment no longer exists in
  // the game at all; the 404 above covers it.)
  delete args.isCreator;

  if (PHONE_ACTIONS.has(actionName)) {
    // Bind the phone identity to the signed-in account.
    args.deviceSecret = accountPhoneSecret(account);
    if (actionName === "phoneRegister") {
      const wanted = typeof args.username === "string" ? args.username : "";
      if (creator) {
        // The creator username stays the creator username.
        args.username = account.username;
        delete args.suggestedUsername;
      } else if (wanted && wanted.trim().toLowerCase() === CREATOR_USERNAME) {
        return sendJson(res, 403, {
          error: "That username is already taken. Pick a different one.",
        });
      } else if (
        typeof args.suggestedUsername === "string" &&
        args.suggestedUsername.trim().toLowerCase() === CREATOR_USERNAME
      ) {
        // A character who happens to share the creator's name still
        // appears in Friends under their own account username.
        args.suggestedUsername = account.username;
      }
    }
    try {
      const result = await store.withSharedSave(async (shared) => {
        const game = openPlayerGameDb(shared);
        try {
          const ctx: Ctx = {
            db: () => game.db as never,
            invalidateQueries: () => undefined,
          };
          const out = await action.handler(ctx, args as never);
          const checked = action.response.parse(out);
          return { result: checked, save: game.serialize() };
        } finally {
          game.close();
        }
      });
      return sendJson(res, 200, result);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong.";
      console.error(`action ${actionName} failed for ${account.username}:`, err);
      return sendJson(res, 400, { error: message });
    }
  }

  try {
    const result = await store.withPlayerSave(account.id, async (fresh) => {
      const game = openPlayerGameDb(fresh.gameDb);
      try {
        const ctx: Ctx = {
          db: () => game.db as never,
          invalidateQueries: () => undefined,
        };
        // Creator home guaranteed for the creator account only,
        // preserving progress; stray creator marks removed for
        // everyone else. Applied before the action so the state the
        // player sees is already correct.
        if (creator) await grantCreatorHome(game);
        else await removeStrayCreatorMark(game);
        await grantPrivateRestore(account, game);
        let out = await action.handler(ctx, args as never);
        if (actionName === "createCharacter") {
          await grantPrivateRestore(account, game);
        }
        if (creator && actionName === "createCharacter") {
          // A brand-new creator character starts in the guaranteed
          // home too; return the fresh state so she sees it at once.
          await grantCreatorHome(game);
          out = await Actions.getState.handler(ctx, {});
        }
        const checked = action.response.parse(out);
        return { result: checked, save: game.serialize() };
      } finally {
        game.close();
      }
    });
    return sendJson(res, 200, result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    console.error(`action ${actionName} failed for ${account.username}:`, err);
    return sendJson(res, 400, { error: message });
  }
}

// ----------------------------------------------------------------- static

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};
const gzipCache = new Map<string, Buffer>();

function serveStatic(req: IncomingMessage, res: ServerResponse, urlPath: string) {
  const decoded = decodeURIComponent(urlPath);
  let filePath = path.join(CLIENT_DIR, decoded === "/" ? "index.html" : decoded);
  if (!filePath.startsWith(CLIENT_DIR) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
    filePath = path.join(CLIENT_DIR, "index.html"); // SPA fallback
  }
  if (!existsSync(filePath)) {
    res.writeHead(503, { "content-type": "text/plain" });
    return res.end("Marina Coast is not built yet. Run: npm install && npm run build");
  }
  const ext = path.extname(filePath).toLowerCase();
  const size = statSync(filePath).size;
  const isAsset = decoded.startsWith("/assets/");
  const headers: Record<string, string> = {
    "content-type": MIME[ext] ?? "application/octet-stream",
    "cache-control": isAsset ? "public, max-age=31536000, immutable" : "no-cache",
    "accept-ranges": "bytes",
  };

  // Range requests: required for audio playback on iPhone Safari.
  const range = req.headers.range;
  if (range && req.method === "GET") {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (start <= end && start < size) {
        res.writeHead(206, {
          ...headers,
          "content-range": `bytes ${start}-${end}/${size}`,
          "content-length": String(end - start + 1),
        });
        return createReadStream(filePath, { start, end }).pipe(res);
      }
    }
  }

  const compressible = [".html", ".js", ".css", ".json", ".svg"].includes(ext);
  if (compressible && String(req.headers["accept-encoding"] ?? "").includes("gzip")) {
    let gz = gzipCache.get(filePath);
    if (!gz) {
      gz = gzipSync(readFileSync(filePath));
      gzipCache.set(filePath, gz);
    }
    res.writeHead(200, { ...headers, "content-encoding": "gzip", "content-length": String(gz.length) });
    return res.end(req.method === "HEAD" ? undefined : gz);
  }
  res.writeHead(200, { ...headers, "content-length": String(size) });
  if (req.method === "HEAD") return res.end();
  return createReadStream(filePath).pipe(res);
}

// ------------------------------------------------------------------ main

const server = createServer(async (req, res) => {
  try {
    res.setHeader("x-content-type-options", "nosniff");
    res.setHeader("referrer-policy", "same-origin");
    const url = new URL(req.url ?? "/", "http://localhost");
    const route = `${req.method} ${url.pathname}`;

    if (route === "GET /api/health") return sendJson(res, 200, { ok: true, game: "Marina Coast", version: "2027-01-01-collected-batch" });

    if (route === "GET /api/me") {
      const account = await currentAccount(req);
      if (account) await renewSession(req, res);
      return sendJson(res, 200, {
        username: account?.username ?? null,
        isCreator: account ? isCreatorAccount(account) : false,
      });
    }

    if (route === "POST /api/register" || route === "POST /api/login") {
      const body = await readJson(req);
      const username = cleanUsername(body.username, route === "POST /api/register");
      const pin = cleanPin(body.pin);
      if (route === "POST /api/register") {
        const account = await store.createAccount(username, hashPin(pin));
        if (!account) {
          return sendJson(res, 409, {
            error: "That username is taken. Pick another one, or log in if it is yours.",
          });
        }
        await startSession(req, res, account.id);
        // Appear in Friends / Phone / Public Chat right away.
        await ensurePhoneProfile(account).catch((err) =>
          console.error("phone profile setup failed:", err),
        );
        return sendJson(res, 200, { username: account.username, isCreator: isCreatorAccount(account) });
      }
      const account = await store.accountByUsername(username.toLowerCase());
      if (!account || !pinMatches(pin, account.pinHash)) {
        return sendJson(res, 401, {
          error: "That username and PIN do not match. Check them and try again.",
        });
      }
      await startSession(req, res, account.id);
      await ensurePhoneProfile(account).catch((err) =>
        console.error("phone profile setup failed:", err),
      );
      return sendJson(res, 200, { username: account.username, isCreator: isCreatorAccount(account) });
    }

    if (route === "POST /api/logout") {
      const token = sessionToken(req);
      if (token) await store.deleteSession(tokenHash(token));
      res.setHeader("set-cookie", `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`);
      return sendJson(res, 200, { ok: true });
    }

    if (route === "POST /api/actions") return await handleAction(req, res);
    if (url.pathname.startsWith("/api/")) return sendJson(res, 404, { error: "Not found." });
    if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res, url.pathname);
    return sendJson(res, 405, { error: "Method not allowed." });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Something went wrong.";
    console.error(err);
    if (!res.headersSent) sendJson(res, 400, { error: message });
  }
});

void store.init();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Marina Coast is open 24 hours on port ${PORT}`);
  console.log(
    DATABASE_URL
      ? "Saves: Postgres via DATABASE_URL (separate save per player, one shared Friends/Phone/Public Chat database)."
      : "Saves: local data/accounts.json (development only — set DATABASE_URL for production).",
  );
  console.log(
    CREATOR_USERNAME
      ? `Creator account: ${CREATOR_USERNAME} (Creator badge; guaranteed home applied silently, never advertised in the game).`
      : "CREATOR_USERNAME is not set — no account will be marked creator. Set it to the creator's registered username (live: Phoenix).",
  );
});
