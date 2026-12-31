ALTER TABLE `gameInformation` ADD `etiId` varchar(191);--> statement-breakpoint
-- links the seeded game information to the eti games of their box art, entries that were renamed since are left alone
UPDATE `gameInformation` SET `etiId` = 'cod2' WHERE `id` = 1 AND `name` = 'Call of Duty 2' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'bfbc2' WHERE `id` = 2 AND `name` = 'Battlefield Bad Company 2' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'bf1942' WHERE `id` = 3 AND `name` = 'Battlefield 1942' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'bf3' WHERE `id` = 4 AND `name` = 'Battlefield 3 & 4' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'wc3' WHERE `id` = 5 AND `name` = 'Warcraft 3' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'cod4' WHERE `id` = 7 AND `name` = 'Call of Duty 4 Modern Warfare' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'cod6' WHERE `id` = 8 AND `name` = 'Call of Duty 6 Modern Warfare 2' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'cncgen' WHERE `id` = 9 AND `name` = 'C&C Generals Zero:Hour' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'goldsrc' WHERE `id` = 11 AND `name` = 'Counter Strike 1.6' AND `etiId` IS NULL;--> statement-breakpoint
UPDATE `gameInformation` SET `etiId` = 'worms' WHERE `id` = 12 AND `name` = 'Worms World Party' AND `etiId` IS NULL;