CREATE TABLE bakery_supplies (
  key TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  units INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE bakery_orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL
);
