CREATE TABLE phone_profiles (
  public_id TEXT PRIMARY KEY,
  device_secret TEXT NOT NULL UNIQUE,
  username TEXT NOT NULL,
  username_lower TEXT NOT NULL UNIQUE,
  mic_on INTEGER NOT NULL DEFAULT 0,
  audience TEXT NOT NULL DEFAULT 'everyone',
  last_seen_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE friend_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  responded_at INTEGER
);
--> statement-breakpoint
CREATE TABLE friendships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  a_public_id TEXT NOT NULL,
  b_public_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX friendships_pair ON friendships (a_public_id, b_public_id);
--> statement-breakpoint
CREATE TABLE text_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  body TEXT NOT NULL,
  read_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE phone_calls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  caller_public_id TEXT NOT NULL,
  callee_public_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ringing',
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  ended_at INTEGER
);
--> statement-breakpoint
CREATE TABLE call_signals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room TEXT NOT NULL,
  from_public_id TEXT NOT NULL,
  to_public_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  payload TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
