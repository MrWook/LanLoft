CREATE TABLE `foodRunLines` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`foodRunId` int NOT NULL,
	`userId` int NOT NULL,
	`menuItemId` int NOT NULL,
	`quantity` int NOT NULL,
	`note` varchar(191) NOT NULL DEFAULT ''
);
--> statement-breakpoint
CREATE TABLE `foodRunMenuItems` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`foodRunId` int NOT NULL,
	`name` varchar(191) NOT NULL,
	`price` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `foodRunParticipants` (
	`foodRunId` int NOT NULL,
	`userId` int NOT NULL,
	`payment` enum('balance','cash') NOT NULL,
	`paidAt` datetime,
	`chargedAmount` int,
	CONSTRAINT PRIMARY KEY(`foodRunId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `foodRuns` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`title` varchar(64) NOT NULL,
	`description` text NOT NULL,
	`hostUserId` int,
	`deadline` datetime NOT NULL,
	`status` enum('open','ordered','delivered','canceled') NOT NULL,
	`createdAt` datetime NOT NULL,
	`orderedAt` datetime,
	`deliveredAt` datetime
);
--> statement-breakpoint
ALTER TABLE `balanceTransactions` MODIFY COLUMN `kind` enum('topUp','payout','payment','refund','foodRunPayment','foodRunCredit','foodRunRefund') NOT NULL;--> statement-breakpoint
ALTER TABLE `balanceTransactions` ADD `foodRunId` int;--> statement-breakpoint
CREATE INDEX `foodRunLines_participant_idx` ON `foodRunLines` (`foodRunId`,`userId`);--> statement-breakpoint
CREATE INDEX `foodRunLines_menuItemId_idx` ON `foodRunLines` (`menuItemId`);--> statement-breakpoint
CREATE INDEX `foodRunMenuItems_foodRunId_idx` ON `foodRunMenuItems` (`foodRunId`);--> statement-breakpoint
CREATE INDEX `foodRunParticipants_userId_idx` ON `foodRunParticipants` (`userId`);--> statement-breakpoint
CREATE INDEX `foodRuns_hostUserId_idx` ON `foodRuns` (`hostUserId`);--> statement-breakpoint
CREATE INDEX `balanceTransactions_foodRunId_idx` ON `balanceTransactions` (`foodRunId`);--> statement-breakpoint
ALTER TABLE `foodRunLines` ADD CONSTRAINT `foodRunLines_menuItemId_foodRunMenuItems_id_fkey` FOREIGN KEY (`menuItemId`) REFERENCES `foodRunMenuItems`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `foodRunLines` ADD CONSTRAINT `foodRunLines_participant_fk` FOREIGN KEY (`foodRunId`,`userId`) REFERENCES `foodRunParticipants`(`foodRunId`,`userId`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `foodRunMenuItems` ADD CONSTRAINT `foodRunMenuItems_foodRunId_foodRuns_id_fkey` FOREIGN KEY (`foodRunId`) REFERENCES `foodRuns`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `foodRunParticipants` ADD CONSTRAINT `foodRunParticipants_foodRunId_foodRuns_id_fkey` FOREIGN KEY (`foodRunId`) REFERENCES `foodRuns`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `foodRunParticipants` ADD CONSTRAINT `foodRunParticipants_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `foodRuns` ADD CONSTRAINT `foodRuns_hostUserId_users_id_fkey` FOREIGN KEY (`hostUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `balanceTransactions` ADD CONSTRAINT `balanceTransactions_foodRunId_foodRuns_id_fkey` FOREIGN KEY (`foodRunId`) REFERENCES `foodRuns`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the food runs gives the user group listing, joining and hosting runs here; managing any run stays with the permission groups of the orga
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'foodRunsList', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'foodRunsJoin', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'foodRunsHost', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the food runs entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 39, 'foodRuns', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
