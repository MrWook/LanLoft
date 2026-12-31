CREATE TABLE `notificationMutes` (
	`userId` int NOT NULL,
	`area` varchar(32) NOT NULL,
	CONSTRAINT PRIMARY KEY(`userId`,`area`)
);
--> statement-breakpoint
ALTER TABLE `announcementUsers` ADD `isSilent` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `quietHoursMode` enum('default','custom','off') DEFAULT 'default' NOT NULL;--> statement-breakpoint
ALTER TABLE `users` ADD `quietHoursStart` varchar(5);--> statement-breakpoint
ALTER TABLE `users` ADD `quietHoursEnd` varchar(5);--> statement-breakpoint
ALTER TABLE `notificationMutes` ADD CONSTRAINT `notificationMutes_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- the settings route only updates the settings that exist, so a database seeded before the default night gets them here.
-- A fresh database has no settings yet, as the migrations run before the seed, which adds them there: the seed runs only
-- while the settings are empty, so this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'quietHoursStart', '01:00' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'quietHoursEnd', '09:00' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the notification preferences gives the user group their permissions here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileNotificationsDetail', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileNotificationsEdit', `id` FROM `permissionGroups` WHERE `name` = 'user';
