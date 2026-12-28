ALTER TABLE player ADD COLUMN has_id integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN has_drivers_license integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN has_debit_card integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN has_credit_card integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN debit_balance_cents integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN credit_limit_cents integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN loan_balance_cents integer NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE owned_houses (
  house_number integer PRIMARY KEY,
  bedrooms integer NOT NULL,
  has_aquarium integer NOT NULL DEFAULT 0,
  price_cents integer NOT NULL,
  loan_cents integer NOT NULL DEFAULT 0,
  created_at integer NOT NULL
);
--> statement-breakpoint
INSERT OR IGNORE INTO owned_houses (house_number, bedrooms, has_aquarium, price_cents, loan_cents, created_at)
SELECT house_number, house_bedrooms, house_has_aquarium, 2600000 + house_bedrooms * 100000 + house_has_aquarium * 150000, 0, CAST(strftime('%s','now') AS integer) * 1000
FROM player WHERE home_kind = 'house' AND house_number IS NOT NULL;
--> statement-breakpoint
UPDATE player SET home_kind = 'house', house_number = 19, house_bedrooms = 4, house_has_aquarium = 1, pet_friendly = 1, has_aquarium = 1 WHERE is_creator = 1;
--> statement-breakpoint
INSERT OR IGNORE INTO owned_houses (house_number, bedrooms, has_aquarium, price_cents, loan_cents, created_at)
SELECT 19, 4, 1, 3150000, 0, CAST(strftime('%s','now') AS integer) * 1000 FROM player WHERE is_creator = 1;
