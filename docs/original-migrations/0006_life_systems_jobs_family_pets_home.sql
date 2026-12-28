ALTER TABLE player ADD COLUMN current_job TEXT;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN floor_dirtiness INTEGER NOT NULL DEFAULT 30;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN dirty_clothes INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN pet_deposit_paid INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN roommate_name TEXT;
--> statement-breakpoint
CREATE TABLE children (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  age INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE pets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE player ADD COLUMN meals_cooked INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN park_visits INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE completed_quests (
  quest_id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
