// Per-player game database.
//
// Marina Coast was built as a single-player save: one `player` row (id 1)
// plus wardrobe/cart/pets/etc. tables, driven by the exact action handlers
// in actions.ts through drizzle-orm. For standalone hosting each account
// gets its OWN copy of that exact SQLite database:
//
//   - On every action call, the player's serialized SQLite database is
//     loaded from Postgres (one bytea column on their account row),
//     deserialized in memory with Node's built-in node:sqlite, and the
//     unchanged handler runs against it via drizzle's sqlite-proxy driver.
//   - After the handler succeeds, the database is serialized again and
//     saved back to Postgres inside the same transaction (the account row
//     is locked with SELECT ... FOR UPDATE, so two taps can never race).
//   - If the handler throws, nothing is saved — the save is untouched.
//
// This keeps every catalog, price, job, quest, and rule in actions.ts
// byte-for-byte identical to the Muse version while giving every player a
// separate, private save. No gameplay code was rewritten for hosting.

import { DatabaseSync } from "node:sqlite";
import { drizzle, type SqliteRemoteDatabase } from "drizzle-orm/sqlite-proxy";
import * as schema from "./schema";

// Final table shapes, consolidated from the original drizzle migrations
// (kept for reference in docs/original-migrations/). Column names, types,
// and defaults match server/src/schema.ts exactly.
const DDL = `
CREATE TABLE IF NOT EXISTS player (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  body_type TEXT NOT NULL,
  season TEXT NOT NULL DEFAULT 'winter',
  money_cents INTEGER NOT NULL DEFAULT 300000,
  hunger INTEGER NOT NULL DEFAULT 80,
  energy INTEGER NOT NULL DEFAULT 90,
  hygiene INTEGER NOT NULL DEFAULT 85,
  temperature_f INTEGER NOT NULL DEFAULT 70,
  worn_top TEXT,
  worn_bottom TEXT,
  worn_dress TEXT,
  worn_shoes TEXT NOT NULL DEFAULT 'white comfy flats',
  shoe_sound TEXT NOT NULL DEFAULT 'sneakers',
  apartment_tier TEXT NOT NULL DEFAULT 'basic',
  apartment_bedrooms INTEGER NOT NULL DEFAULT 1,
  apartment_bathrooms INTEGER NOT NULL DEFAULT 1,
  apartment_floor INTEGER NOT NULL DEFAULT 1,
  apartment_sqft INTEGER NOT NULL DEFAULT 850,
  rent_cents INTEGER NOT NULL DEFAULT 80000,
  first_month_free INTEGER NOT NULL DEFAULT 1,
  pet_friendly INTEGER NOT NULL DEFAULT 0,
  has_aquarium INTEGER NOT NULL DEFAULT 0,
  is_creator INTEGER NOT NULL DEFAULT 0,
  current_job TEXT,
  floor_dirtiness INTEGER NOT NULL DEFAULT 30,
  dirty_clothes INTEGER NOT NULL DEFAULT 0,
  pet_deposit_paid INTEGER NOT NULL DEFAULT 0,
  roommate_name TEXT,
  meals_cooked INTEGER NOT NULL DEFAULT 0,
  park_visits INTEGER NOT NULL DEFAULT 0,
  know_history INTEGER NOT NULL DEFAULT 0,
  know_cooking INTEGER NOT NULL DEFAULT 0,
  know_science INTEGER NOT NULL DEFAULT 0,
  know_music INTEGER NOT NULL DEFAULT 0,
  know_gardening INTEGER NOT NULL DEFAULT 0,
  look_description TEXT NOT NULL DEFAULT '',
  look_repick_done INTEGER NOT NULL DEFAULT 0,
  worn_accessories TEXT NOT NULL DEFAULT '',
  sea_starter_granted INTEGER NOT NULL DEFAULT 0,
  beach_steps INTEGER NOT NULL DEFAULT 0,
  home_kind TEXT NOT NULL DEFAULT 'apartment',
  house_number INTEGER,
  house_bedrooms INTEGER NOT NULL DEFAULT 0,
  house_has_aquarium INTEGER NOT NULL DEFAULT 0,
  house_has_porch INTEGER NOT NULL DEFAULT 1,
  has_id INTEGER NOT NULL DEFAULT 0,
  has_drivers_license INTEGER NOT NULL DEFAULT 0,
  has_debit_card INTEGER NOT NULL DEFAULT 0,
  has_credit_card INTEGER NOT NULL DEFAULT 0,
  debit_balance_cents INTEGER NOT NULL DEFAULT 0,
  credit_limit_cents INTEGER NOT NULL DEFAULT 0,
  loan_balance_cents INTEGER NOT NULL DEFAULT 0,
  house_wall_color TEXT NOT NULL DEFAULT 'soft sandy cream',
  house_flooring TEXT NOT NULL DEFAULT 'warm pale wood',
  house_countertop TEXT NOT NULL DEFAULT 'warm butcher block',
  room_customizations TEXT NOT NULL DEFAULT '{}',
  starter_cookware_granted INTEGER NOT NULL DEFAULT 0,
  inconvenience_grant_done INTEGER NOT NULL DEFAULT 0,
  private_restore_grant_done INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS wardrobe_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, type TEXT NOT NULL, category TEXT NOT NULL,
  color TEXT NOT NULL, price_cents INTEGER NOT NULL,
  equipped INTEGER NOT NULL DEFAULT 0, placement TEXT,
  home_place TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS children (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, age INTEGER NOT NULL,
  look_description TEXT NOT NULL DEFAULT '',
  ethnicity TEXT NOT NULL DEFAULT '',
  source_id TEXT NOT NULL DEFAULT '',
  allowance_cents INTEGER NOT NULL DEFAULT 0,
  allowance_balance_cents INTEGER NOT NULL DEFAULT 0,
  whereabouts TEXT NOT NULL DEFAULT 'at home',
  with_whom TEXT NOT NULL DEFAULT '',
  personality TEXT NOT NULL DEFAULT '',
  kid_state TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS child_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  child_id INTEGER NOT NULL, item_name TEXT NOT NULL,
  price_cents INTEGER NOT NULL, kind TEXT NOT NULL DEFAULT 'buy',
  detail TEXT NOT NULL DEFAULT '', place_key TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS pets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL, name TEXT NOT NULL,
  illness TEXT, last_treated_at INTEGER,
  last_shots_at INTEGER, next_shots_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS completed_quests (
  quest_id TEXT PRIMARY KEY, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS learned_facts (
  id TEXT PRIMARY KEY, topic TEXT NOT NULL, text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS discovered_recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE, ingredients TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, type TEXT NOT NULL, category TEXT NOT NULL,
  color TEXT NOT NULL, price_cents INTEGER NOT NULL,
  section TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'cart',
  placement TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bakery_supplies (
  key TEXT PRIMARY KEY, label TEXT NOT NULL, units INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS bakery_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL, description TEXT NOT NULL,
  price_cents INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS bakery_prep_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_name TEXT NOT NULL, amount INTEGER NOT NULL,
  decoration TEXT NOT NULL, destination TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sea_creatures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL, label TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'common', size TEXT NOT NULL DEFAULT 'small',
  location TEXT NOT NULL DEFAULT 'catch', source TEXT NOT NULL DEFAULT 'caught',
  sell_price_cents INTEGER NOT NULL DEFAULT 500,
  can_tank INTEGER NOT NULL DEFAULT 1, can_cook INTEGER NOT NULL DEFAULT 1,
  breedable INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS public_tank (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL, label TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'common', size TEXT NOT NULL DEFAULT 'small',
  sell_price_cents INTEGER NOT NULL DEFAULT 500, can_cook INTEGER NOT NULL DEFAULT 1,
  from_username TEXT NOT NULL DEFAULT '', created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shells (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL, rarity TEXT NOT NULL DEFAULT 'plain',
  status TEXT NOT NULL DEFAULT 'basket',
  sell_price_cents INTEGER NOT NULL DEFAULT 100, crafted_into TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS nets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  size TEXT NOT NULL, location TEXT NOT NULL DEFAULT 'owned',
  equipped INTEGER NOT NULL DEFAULT 0, set_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS breeding_journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL, label TEXT NOT NULL, babies INTEGER NOT NULL,
  note TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS gift_basket_sends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  basket_name TEXT NOT NULL, house_number INTEGER, note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS owned_houses (
  house_number INTEGER PRIMARY KEY, bedrooms INTEGER NOT NULL,
  has_aquarium INTEGER NOT NULL DEFAULT 0,
  has_porch INTEGER NOT NULL DEFAULT 1, price_cents INTEGER NOT NULL,
  loan_cents INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
);
-- People / phone / texts / calls / voice / Public Chat. In standalone
-- hosting these tables live in ONE shared database (see index.ts:
-- withSharedSave), so every player sees every other player, while
-- each player's own town save stays separate and private.
CREATE TABLE IF NOT EXISTS phone_profiles (
  public_id TEXT PRIMARY KEY,
  device_secret TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  mic_on INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0,
  kicked INTEGER NOT NULL DEFAULT 0,
  audience TEXT NOT NULL DEFAULT 'everyone',
  home_kind TEXT NOT NULL DEFAULT 'apartment',
  home_label TEXT NOT NULL DEFAULT '',
  home_detail TEXT NOT NULL DEFAULT '',
  apartment_number INTEGER,
  house_number INTEGER,
  house_bedrooms INTEGER NOT NULL DEFAULT 0,
  apartment_tier TEXT NOT NULL DEFAULT 'basic',
  apartment_bedrooms INTEGER NOT NULL DEFAULT 1,
  apartment_floor INTEGER NOT NULL DEFAULT 1,
  area TEXT NOT NULL DEFAULT '',
  area_label TEXT NOT NULL DEFAULT '',
  area_at INTEGER,
  together_with TEXT NOT NULL DEFAULT '',
  together_name TEXT NOT NULL DEFAULT '',
  child_presence TEXT NOT NULL DEFAULT '[]',
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  responded_at INTEGER
);
CREATE TABLE IF NOT EXISTS friendships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  a_public_id TEXT NOT NULL,
  b_public_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS friendships_pair ON friendships (a_public_id, b_public_id);
CREATE TABLE IF NOT EXISTS text_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  body TEXT NOT NULL,
  reply_to_id INTEGER,
  reply_to_username TEXT NOT NULL DEFAULT '',
  reply_to_body TEXT NOT NULL DEFAULT '',
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS phone_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caller_public_id TEXT NOT NULL,
  callee_public_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ringing',
  participants TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  ended_at INTEGER
);
CREATE TABLE IF NOT EXISTS call_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS public_chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  username TEXT NOT NULL,
  body TEXT NOT NULL,
  reply_to_id INTEGER,
  reply_to_username TEXT NOT NULL DEFAULT '',
  reply_to_body TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS message_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reporter_public_id TEXT NOT NULL,
  reporter_username TEXT NOT NULL,
  kind TEXT NOT NULL,
  message_id INTEGER NOT NULL,
  reported_public_id TEXT NOT NULL,
  reported_username TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS door_visits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL, from_username TEXT NOT NULL,
  to_public_id TEXT NOT NULL, kind TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL, responded_at INTEGER
);
CREATE TABLE IF NOT EXISTS player_gifts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL, from_username TEXT NOT NULL,
  to_public_id TEXT NOT NULL, title TEXT NOT NULL,
  contents TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'waiting',
  created_at INTEGER NOT NULL, collected_at INTEGER
);
CREATE TABLE IF NOT EXISTS push_subscriptions (
  endpoint TEXT PRIMARY KEY, public_id TEXT NOT NULL,
  p256dh TEXT NOT NULL, auth TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS server_keys (
  key TEXT PRIMARY KEY, value TEXT NOT NULL
);
`;

export interface PlayerGameDb {
  db: SqliteRemoteDatabase<typeof schema>;
  /** Serialize the (possibly updated) save for storage. */
  serialize(): Buffer;
  close(): void;
}

/** Open a player's save (or a brand-new empty town for a new account). */
export function openPlayerGameDb(saved: Buffer | null): PlayerGameDb {
  const sqlite = new DatabaseSync(":memory:");
  if (saved && saved.length > 0) {
    sqlite.deserialize(new Uint8Array(saved));
  }
  // Idempotent: creates tables for a new player, no-op for an existing save.
  sqlite.exec(DDL);
  // Existing saves (made before a column existed) gain new columns in
  // place — progress, money, items, and home are never touched. This
  // mirrors the original drizzle migrations (docs/original-migrations/).
  const addColumnIfMissing = (table: string, column: string, ddl: string) => {
    const cols = sqlite
      .prepare(`PRAGMA table_info(${table})`)
      .all() as { name: string }[];
    if (cols.length > 0 && !cols.some((c) => c.name === column)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${ddl}`);
    }
  };
  addColumnIfMissing("player", "house_has_porch", "house_has_porch INTEGER NOT NULL DEFAULT 1");
  addColumnIfMissing("owned_houses", "has_porch", "has_porch INTEGER NOT NULL DEFAULT 1");
  // v37 family expansion: existing children gain the new fields with
  // safe defaults; nobody's family, money, or progress is touched.
  addColumnIfMissing("children", "look_description", "look_description TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("children", "ethnicity", "ethnicity TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("children", "source_id", "source_id TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("children", "allowance_cents", "allowance_cents INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("children", "allowance_balance_cents", "allowance_balance_cents INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("children", "whereabouts", "whereabouts TEXT NOT NULL DEFAULT 'at home'");
  addColumnIfMissing("children", "with_whom", "with_whom TEXT NOT NULL DEFAULT ''");
  // Kids system (Selena, 2026-12-30): personality/memory/stats JSON,
  // richer ask kinds, shared child presence for park/beach play.
  addColumnIfMissing("children", "personality", "personality TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("children", "kid_state", "kid_state TEXT NOT NULL DEFAULT '{}'");
  addColumnIfMissing("child_requests", "kind", "kind TEXT NOT NULL DEFAULT 'buy'");
  addColumnIfMissing("child_requests", "detail", "detail TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("child_requests", "place_key", "place_key TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "child_presence", "child_presence TEXT NOT NULL DEFAULT '[]'");
  // Group calls: additive participants JSON, existing calls untouched.
  addColumnIfMissing("phone_calls", "participants", "participants TEXT NOT NULL DEFAULT '[]'");
  // Big home batch: additive only, existing saves keep everything.
  addColumnIfMissing("player", "house_countertop", "house_countertop TEXT NOT NULL DEFAULT 'warm butcher block'");
  addColumnIfMissing("player", "room_customizations", "room_customizations TEXT NOT NULL DEFAULT '{}'");
  addColumnIfMissing("player", "starter_cookware_granted", "starter_cookware_granted INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("wardrobe_items", "home_place", "home_place TEXT NOT NULL DEFAULT ''");
  // Look re-pick (Selena, 2026-12-29): existing players choose how
  // their character looks again once — username, progress, money,
  // items, job, and home untouched. Default 0 = still to do.
  addColumnIfMissing("player", "look_repick_done", "look_repick_done INTEGER NOT NULL DEFAULT 0");
  // Food court job removed (Selena, 2026-12-29: no mall anymore).
  // Anyone holding it is simply jobless until they apply elsewhere;
  // money and progress are untouched.
  try { sqlite.exec("UPDATE player SET current_job = NULL WHERE current_job = 'food-court-worker'"); } catch { /* no player table yet */ }
  // Creator moderation: existing shared phone profiles gain the
  // mute/kick flags with safe defaults; nobody is muted or kicked
  // by the migration itself.
  // $100 inconvenience gift (Selena, 2026-12-29): existing players
  // gain the flag at 0, so loadState pays it exactly once.
  addColumnIfMissing("player", "inconvenience_grant_done", "inconvenience_grant_done INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("player", "private_restore_grant_done", "private_restore_grant_done INTEGER NOT NULL DEFAULT 0");
  // Apartments directory / nearby / together on phone profiles.
  addColumnIfMissing("phone_profiles", "home_kind", "home_kind TEXT NOT NULL DEFAULT 'apartment'");
  addColumnIfMissing("phone_profiles", "home_label", "home_label TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "home_detail", "home_detail TEXT NOT NULL DEFAULT ''");
  // Home labels (Selena, 2026-12-29): unique apartment number +
  // structured home facts on every profile, additive only.
  addColumnIfMissing("phone_profiles", "apartment_number", "apartment_number INTEGER");
  addColumnIfMissing("phone_profiles", "house_number", "house_number INTEGER");
  addColumnIfMissing("phone_profiles", "house_bedrooms", "house_bedrooms INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("phone_profiles", "apartment_tier", "apartment_tier TEXT NOT NULL DEFAULT 'basic'");
  addColumnIfMissing("phone_profiles", "apartment_bedrooms", "apartment_bedrooms INTEGER NOT NULL DEFAULT 1");
  addColumnIfMissing("phone_profiles", "apartment_floor", "apartment_floor INTEGER NOT NULL DEFAULT 1");
  addColumnIfMissing("phone_profiles", "area", "area TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "area_label", "area_label TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "area_at", "area_at INTEGER");
  addColumnIfMissing("phone_profiles", "together_with", "together_with TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "together_name", "together_name TEXT NOT NULL DEFAULT ''");
  addColumnIfMissing("phone_profiles", "muted", "muted INTEGER NOT NULL DEFAULT 0");
  addColumnIfMissing("phone_profiles", "kicked", "kicked INTEGER NOT NULL DEFAULT 0");
  // Message actions: replies + reports, additive only.
  for (const table of ["text_messages", "public_chat_messages"]) {
    addColumnIfMissing(table, "reply_to_id", "reply_to_id INTEGER");
    addColumnIfMissing(table, "reply_to_username", "reply_to_username TEXT NOT NULL DEFAULT ''");
    addColumnIfMissing(table, "reply_to_body", "reply_to_body TEXT NOT NULL DEFAULT ''");
  }

  const runOne = (sql: string, params: unknown[], method: string) => {
    const stmt = sqlite.prepare(sql);
    // node:sqlite returns rows as objects; drizzle's proxy driver wants
    // value arrays in column order.
    stmt.setReturnArrays(true);
    const bound = params.map((p) =>
      p instanceof Date ? p.getTime() : (p as string | number | bigint | null),
    );
    if (method === "run") {
      stmt.run(...bound);
      return { rows: [] as unknown[] };
    }
    if (method === "get") {
      const row = stmt.get(...bound) as unknown[] | undefined;
      return { rows: row ?? [] };
    }
    // "all" and "values"
    return { rows: stmt.all(...bound) as unknown as unknown[][] };
  };

  const db = drizzle(
    async (sql, params, method) => runOne(sql, params, method),
    async (batch) => batch.map((q) => runOne(q.sql, q.params, q.method)),
    { schema },
  );

  return {
    db,
    serialize: () => Buffer.from(sqlite.serialize()),
    close: () => sqlite.close(),
  };
}
