-- The food and technic pages were never built, so their menu entries and markup content go away.
DELETE FROM `menu` WHERE `titleKey` IN ('food', 'technic');
--> statement-breakpoint
DELETE FROM `markupContent` WHERE `name` IN ('food', 'technic');
