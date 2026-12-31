CREATE TABLE `scheduledAnnouncements` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`message` varchar(280) NOT NULL,
	`sendAt` datetime NOT NULL,
	`createdAt` datetime NOT NULL,
	`createdBy` int
);
--> statement-breakpoint
CREATE TABLE `scheduledAnnouncementTargets` (
	`scheduledAnnouncementId` int NOT NULL,
	`kind` enum('user','tournament','permissionGroup','seatingPlan') NOT NULL,
	`targetId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`scheduledAnnouncementId`,`kind`,`targetId`)
);
--> statement-breakpoint
CREATE INDEX `scheduledAnnouncements_sendAt_idx` ON `scheduledAnnouncements` (`sendAt`);--> statement-breakpoint
ALTER TABLE `scheduledAnnouncements` ADD CONSTRAINT `scheduledAnnouncements_createdBy_users_id_fkey` FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `scheduledAnnouncementTargets` ADD CONSTRAINT `scheduledAnnouncementTargets_Gu0LlfqUQSvQ_fkey` FOREIGN KEY (`scheduledAnnouncementId`) REFERENCES `scheduledAnnouncements`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'announcementsScheduledDelete', `permissionGroupId` FROM `permissions` WHERE `name` = 'announcementsCreate';
