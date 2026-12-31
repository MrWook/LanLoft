CREATE TABLE `downloadCategories` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(64) NOT NULL,
	`position` int NOT NULL
);
--> statement-breakpoint
ALTER TABLE `downloads` ADD `categoryId` int;--> statement-breakpoint
ALTER TABLE `downloads` ADD `gameName` varchar(191);--> statement-breakpoint
ALTER TABLE `downloads` ADD `isMustHave` boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `categoryId` ON `downloads` (`categoryId`);--> statement-breakpoint
CREATE INDEX `gameName` ON `downloads` (`gameName`);--> statement-breakpoint
ALTER TABLE `downloads` ADD CONSTRAINT `downloads_categoryId_downloadCategories_id_fkey` FOREIGN KEY (`categoryId`) REFERENCES `downloadCategories`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `downloads` ADD CONSTRAINT `downloads_gameName_games_name_fkey` FOREIGN KEY (`gameName`) REFERENCES `games`(`name`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
-- The five starting categories of a database that has run before, in the language of the party. A fresh database has no
-- settings yet, as the migrations run before the seed, which adds them there (seeds/seedDownloadCategories.ts), so this
-- must not insert into an empty settings table; and it leaves a table the staff filled alone.
INSERT INTO `downloadCategories` (`name`, `position`) SELECT `seed`.`name`, `seed`.`position` FROM (SELECT 'Spiel' AS `name`, 0 AS `position` UNION ALL SELECT 'Patch', 1 UNION ALL SELECT 'Tool', 2 UNION ALL SELECT 'Karte', 3 UNION ALL SELECT 'Sonstiges', 4) AS `seed` WHERE EXISTS (SELECT 1 FROM `settings` WHERE `name` = 'language' AND `value` = 'de') AND NOT EXISTS (SELECT 1 FROM `downloadCategories`);--> statement-breakpoint
INSERT INTO `downloadCategories` (`name`, `position`) SELECT `seed`.`name`, `seed`.`position` FROM (SELECT 'Game' AS `name`, 0 AS `position` UNION ALL SELECT 'Patch', 1 UNION ALL SELECT 'Tool', 2 UNION ALL SELECT 'Map', 3 UNION ALL SELECT 'Other', 4) AS `seed` WHERE EXISTS (SELECT 1 FROM `settings`) AND NOT EXISTS (SELECT 1 FROM `downloadCategories`);
