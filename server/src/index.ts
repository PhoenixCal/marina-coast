// Marina Coast standalone server (GitHub + Render + Neon).
//
// - Serves the built client (dist-client/) including all picked sound,
//   music, and wave audio, with HTTP Range support (iPhone Safari needs
//   range requests to play audio) and long-lived caching for hashed assets.
// - Username + PIN accounts. Each account's save is its own isolated copy
//   of the exact game database (see game-db.ts), stored in Postgres via
//   the DATABASE_URL environment variable. No secrets in code or git:
//   DATABASE_URL and CREATOR_USERNAME come from the host's env settings.
// - The account whose username matches CREATOR_USERNAME is the creator:
//   character creation starts them in House 19 (4 bedrooms, big aquarium),
//   and only that account can claim the creator house. Everyone else
//   starts in a basic one-bedroom apartment, exactly as in the game.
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
import { gzipSync } from "node:zlib";
import pg from "pg";
import { Actions } from "./actions";
import { openPlayerGameDb } from "./game-db";
import * as schema from "./schema";
import type { Ctx } from "./sdk-shim";

const PORT = Number(process.env.PORT ?? 3000);
const DATABASE_URL = process.env.DATABASE_URL ?? "";
const CREATOR_USERNAME = (process.env.CREATOR_USERNAME ?? "").trim().toLowerCase();
const SESSION_COOKIE = "marina_session";
const SESSION_DAYS = 180;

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
  /** Run fn against the player's save under lock; persist what it returns. */
  withPlayerSave<T>(
    accountId: number,
    fn: (account: Account) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T>;
}

class PgStore implements Store {
  private pool: pg.Pool;
  constructor(url: string) {
    const isLocal = /@(localhost|127\.0\.0\.1)/.test(url);
    this.pool = new pg.Pool({
      connectionString: url,
      max: 5,
      ssl: isLocal || url.includes("sslmode=disable")
        ? undefined
        : { rejectUnauthorized: false },
    });
  }
  async init() {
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
    `);
  }
  private row(r: Record<string, unknown>): Account {
    return {
      id: r.id as number,
      username: r.username as string,
      pinHash: r.pin_hash as string,
      gameDb: (r.game_db as Buffer | null) ?? null,
    };
  }
  async createAccount(username: string, pinHash: string) {
    const res = await this.pool.query(
      `INSERT INTO marina_accounts (username, username_lower, pin_hash)
       VALUES ($1, $2, $3) ON CONFLICT (username_lower) DO NOTHING
       RETURNING id, username, pin_hash, game_db`,
      [username, username.toLowerCase(), pinHash],
    );
    return res.rows[0] ? this.row(res.rows[0]) : null;
  }
  async accountByUsername(usernameLower: string) {
    const res = await this.pool.query(
      "SELECT id, username, pin_hash, game_db FROM marina_accounts WHERE username_lower = $1",
      [usernameLower],
    );
    return res.rows[0] ? this.row(res.rows[0]) : null;
  }
  async createSession(accountId: number, tokenHash: string, expiresAt: Date) {
    await this.pool.query(
      "INSERT INTO marina_sessions (token_hash, account_id, expires_at) VALUES ($1, $2, $3)",
      [tokenHash, accountId, expiresAt],
    );
  }
  async accountBySession(tokenHash: string) {
    const res = await this.pool.query(
      `SELECT a.id, a.username, a.pin_hash, a.game_db
       FROM marina_sessions s JOIN marina_accounts a ON a.id = s.account_id
       WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [tokenHash],
    );
    return res.rows[0] ? this.row(res.rows[0]) : null;
  }
  async deleteSession(tokenHash: string) {
    await this.pool.query("DELETE FROM marina_sessions WHERE token_hash = $1", [tokenHash]);
  }
  async withPlayerSave<T>(
    accountId: number,
    fn: (account: Account) => Promise<{ result: T; save: Buffer }>,
  ): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      const res = await client.query(
        "SELECT id, username, pin_hash, game_db FROM marina_accounts WHERE id = $1 FOR UPDATE",
        [accountId],
      );
      if (!res.rows[0]) throw new Error("Account not found. Please log in again.");
      const { result, save } = await fn(this.row(res.rows[0]));
      await client.query(
        "UPDATE marina_accounts SET game_db = $2, updated_at = now() WHERE id = $1",
        [accountId, save],
      );
      await client.query("COMMIT");
      return result;
    } catch (err) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

// Dev-only fallback (no DATABASE_URL): a JSON file on this machine.
class FileStore implements Store {
  private file = path.resolve(process.cwd(), "data/accounts.json");
  private data: {
    nextId: number;
    accounts: (Omit<Account, "gameDb"> & { gameDb: string | null })[];
    sessions: { tokenHash: string; accountId: number; expiresAt: string }[];
  } = { nextId: 1, accounts: [], sessions: [] };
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

async function startSession(req: IncomingMessage, res: ServerResponse, accountId: number) {
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await store.createSession(accountId, tokenHash(token), expires);
  const secure = req.headers["x-forwarded-proto"] === "https" ? "; Secure" : "";
  res.setHeader(
    "set-cookie",
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; ` +
      `Max-Age=${SESSION_DAYS * 24 * 60 * 60}${secure}`,
  );
}

// Simple per-IP throttle for login/register attempts.
const attempts = new Map<string, { count: number; resetAt: number }>();
function throttled(req: IncomingMessage): boolean {
  const ip = String(req.headers["x-forwarded-for"] ?? req.socket.remoteAddress ?? "?")
    .split(",")[0]!
    .trim();
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 30;
}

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

function cleanUsername(value: unknown): string {
  const username = typeof value === "string" ? value.trim() : "";
  if (username.length < 2 || username.length > 30 || /[\u0000-\u001f<>]/.test(username)) {
    throw new Error("Pick a username between 2 and 30 characters.");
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

async function handleAction(req: IncomingMessage, res: ServerResponse) {
  const account = await currentAccount(req);
  if (!account) return sendJson(res, 401, { error: "Please log in first." });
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

  // Creator rules, enforced by the server (the game UI is unchanged):
  // only the creator account starts in / can claim House 19.
  if (actionName === "createCharacter") args.isCreator = creator;
  if (actionName === "claimCreatorApartment" && !creator) {
    return sendJson(res, 403, {
      error: "House 19 is the creator's guaranteed home. Your own home is waiting for you in town.",
    });
  }

  try {
    const result = await store.withPlayerSave(account.id, async (fresh) => {
      const game = openPlayerGameDb(fresh.gameDb);
      try {
        const ctx: Ctx = {
          db: () => game.db as never,
          invalidateQueries: () => undefined,
        };
        // The creator's House 19 is guaranteed: if the creator account has
        // a character who is not marked creator yet (for example the
        // account was made before CREATOR_USERNAME was set), claim it now,
        // preserving all progress — the same handler the game itself uses.
        if (creator && actionName !== "createCharacter" && actionName !== "claimCreatorApartment") {
          const [player] = await game.db.select().from(schema.player).limit(1);
          if (player && player.isCreator !== 1) {
            await Actions.claimCreatorApartment.handler(ctx, {});
          }
        }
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

// ----------------------------------------------------------------- static

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".json": "application/json",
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

    if (route === "GET /api/health") return sendJson(res, 200, { ok: true, game: "Marina Coast" });

    if (route === "GET /api/me") {
      const account = await currentAccount(req);
      return sendJson(res, 200, {
        username: account?.username ?? null,
        isCreator: account ? isCreatorAccount(account) : false,
      });
    }

    if (route === "POST /api/register" || route === "POST /api/login") {
      if (throttled(req)) {
        return sendJson(res, 429, { error: "Too many tries. Wait a few minutes and try again." });
      }
      const body = await readJson(req);
      const username = cleanUsername(body.username);
      const pin = cleanPin(body.pin);
      if (route === "POST /api/register") {
        const account = await store.createAccount(username, hashPin(pin));
        if (!account) {
          return sendJson(res, 409, {
            error: "That username is taken. Pick another one, or log in if it is yours.",
          });
        }
        await startSession(req, res, account.id);
        return sendJson(res, 200, { username: account.username, isCreator: isCreatorAccount(account) });
      }
      const account = await store.accountByUsername(username.toLowerCase());
      if (!account || !pinMatches(pin, account.pinHash)) {
        return sendJson(res, 401, {
          error: "That username and PIN do not match. Check them and try again.",
        });
      }
      await startSession(req, res, account.id);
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

await store.init();
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Marina Coast is open 24 hours on port ${PORT}`);
  console.log(
    DATABASE_URL
      ? "Saves: Postgres via DATABASE_URL (separate save per player)."
      : "Saves: local data/accounts.json (development only — set DATABASE_URL for production).",
  );
  console.log(
    CREATOR_USERNAME
      ? `Creator account: ${CREATOR_USERNAME} (House 19 guaranteed).`
      : "CREATOR_USERNAME is not set — no account will get the creator House 19. Set it to Selena's username.",
  );
});
