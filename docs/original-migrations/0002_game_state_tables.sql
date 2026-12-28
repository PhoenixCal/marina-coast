DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE player (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  body_type TEXT NOT NULL,
  season TEXT NOT NULL DEFAULT 'winter',
  money_cents INTEGER NOT NULL DEFAULT 20000,
  hunger INTEGER NOT NULL DEFAULT 80,
  energy INTEGER NOT NULL DEFAULT 90,
  hygiene INTEGER NOT NULL DEFAULT 85,
  temperature_f INTEGER NOT NULL DEFAULT 70,
  worn_top TEXT,
  worn_bottom TEXT,
  worn_dress TEXT,
  worn_shoes TEXT NOT NULL DEFAULT 'white sneakers',
  shoe_sound TEXT NOT NULL DEFAULT 'sneakers',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE wardrobe_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  color TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE cart_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  category TEXT NOT NULL,
  color TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  section TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'cart',
  created_at INTEGER NOT NULL
);
