CREATE TABLE `timetableReminders` (
	`timetableId` int NOT NULL,
	`userId` int NOT NULL,
	`sentFor` datetime,
	CONSTRAINT PRIMARY KEY(`timetableId`,`userId`),
	CONSTRAINT `timetableReminders_timetableId_timetable_id_fkey` FOREIGN KEY (`timetableId`) REFERENCES `timetable`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
	CONSTRAINT `timetableReminders_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT
);

--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the reminders gives the user group their permissions here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'timetableRemind', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'timetableReminders', `id` FROM `permissionGroups` WHERE `name` = 'user';
