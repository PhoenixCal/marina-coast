ALTER TABLE wardrobe_items ADD COLUMN placement TEXT;
--> statement-breakpoint
ALTER TABLE cart_items ADD COLUMN placement TEXT;
--> statement-breakpoint
ALTER TABLE nets ADD COLUMN equipped INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
UPDATE nets SET equipped = 1 WHERE location = 'owned';
