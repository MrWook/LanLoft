CREATE TABLE `dutyAvailabilities` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`userId` int NOT NULL,
	`start` datetime NOT NULL,
	`end` datetime NOT NULL,
	`note` varchar(100)
);
--> statement-breakpoint
CREATE TABLE `dutyPreferences` (
	`userId` int PRIMARY KEY,
	`text` varchar(300) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dutyAvailabilities_userId_idx` ON `dutyAvailabilities` (`userId`);--> statement-breakpoint
ALTER TABLE `dutyAvailabilities` ADD CONSTRAINT `dutyAvailabilities_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `dutyPreferences` ADD CONSTRAINT `dutyPreferences_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the availability gives every group that lists the duty rota the new permission here
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutyAvailabilityEdit', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyList';
