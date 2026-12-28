CREATE TABLE bakery_prep_batches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_name TEXT NOT NULL,
  amount INTEGER NOT NULL,
  decoration TEXT NOT NULL,
  destination TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
