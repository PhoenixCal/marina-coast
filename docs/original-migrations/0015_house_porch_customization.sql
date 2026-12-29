ALTER TABLE player ADD COLUMN house_has_porch INTEGER NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE owned_houses ADD COLUMN has_porch INTEGER NOT NULL DEFAULT 1;
