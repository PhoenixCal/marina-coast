ALTER TABLE player ADD COLUMN know_history INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN know_cooking INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN know_science INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN know_music INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN know_gardening INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE learned_facts (
  id TEXT PRIMARY KEY,
  topic TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE discovered_recipes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  ingredients TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
