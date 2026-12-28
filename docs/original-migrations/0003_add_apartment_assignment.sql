ALTER TABLE player ADD COLUMN apartment_tier TEXT NOT NULL DEFAULT 'basic';
--> statement-breakpoint
ALTER TABLE player ADD COLUMN apartment_bedrooms INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN apartment_bathrooms INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN apartment_floor INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN apartment_sqft INTEGER NOT NULL DEFAULT 850;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN rent_cents INTEGER NOT NULL DEFAULT 80000;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN first_month_free INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN pet_friendly INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE player ADD COLUMN has_aquarium INTEGER NOT NULL DEFAULT 0;
