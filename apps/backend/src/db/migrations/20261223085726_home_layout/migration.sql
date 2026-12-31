CREATE TABLE `homeLayouts` (
	`userId` int PRIMARY KEY,
	`sectionOrder` varchar(512),
	`hiddenSections` varchar(512) NOT NULL DEFAULT ''
);
--> statement-breakpoint
ALTER TABLE `homeLayouts` ADD CONSTRAINT `homeLayouts_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- the settings route only updates the settings that exist, so a database seeded before the home layouts gets the default order here.
-- A fresh database has no settings yet, as the migrations run before the seed, which adds it there: the seed runs only
-- while the settings are empty, so this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'homeSections', 'nowNext,weekend,firstSteps,gameSearch,tournaments,playing,faq,server,gameInformation,rules' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the home layouts gives the user group their permissions here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileHomeLayoutDetail', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileHomeLayoutEdit', `id` FROM `permissionGroups` WHERE `name` = 'user';
