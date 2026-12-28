ALTER TABLE player ADD COLUMN look_description TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE player ADD COLUMN worn_accessories TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE player ADD COLUMN sea_starter_granted INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN beach_steps INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN home_kind TEXT NOT NULL DEFAULT 'apartment';
--> statement-breakpoint
ALTER TABLE player ADD COLUMN house_number INTEGER;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN house_bedrooms INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN house_has_aquarium INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN house_wall_color TEXT NOT NULL DEFAULT 'soft sandy cream';
--> statement-breakpoint
ALTER TABLE player ADD COLUMN house_flooring TEXT NOT NULL DEFAULT 'warm pale wood';
--> statement-breakpoint
ALTER TABLE wardrobe_items ADD COLUMN equipped INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE player SET worn_shoes = 'white comfy flats' WHERE worn_shoes LIKE '%sneakers%';
--> statement-breakpoint
UPDATE wardrobe_items SET name = replace(name, 'sneakers', 'comfy flats') WHERE name LIKE '%sneakers%';
--> statement-breakpoint
UPDATE cart_items SET name = replace(name, 'sneakers', 'comfy flats') WHERE name LIKE '%sneakers%';
--> statement-breakpoint
CREATE TABLE sea_creatures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL,
  label TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'common',
  size TEXT NOT NULL DEFAULT 'small',
  location TEXT NOT NULL DEFAULT 'catch',
  source TEXT NOT NULL DEFAULT 'caught',
  sell_price_cents INTEGER NOT NULL DEFAULT 500,
  can_tank INTEGER NOT NULL DEFAULT 1,
  can_cook INTEGER NOT NULL DEFAULT 1,
  breedable INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE shells (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  rarity TEXT NOT NULL DEFAULT 'plain',
  status TEXT NOT NULL DEFAULT 'basket',
  sell_price_cents INTEGER NOT NULL DEFAULT 100,
  crafted_into TEXT,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE nets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  size TEXT NOT NULL,
  location TEXT NOT NULL DEFAULT 'owned',
  set_at INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE breeding_journal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  species TEXT NOT NULL,
  label TEXT NOT NULL,
  babies INTEGER NOT NULL,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE gift_basket_sends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  basket_name TEXT NOT NULL,
  house_number INTEGER,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
