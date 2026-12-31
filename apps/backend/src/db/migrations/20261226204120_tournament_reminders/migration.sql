CREATE TABLE `tournamentReminders` (
	`tournamentId` int NOT NULL,
	`userId` int NOT NULL,
	`sentForStart` datetime,
	`isImplicit` boolean NOT NULL DEFAULT false,
	CONSTRAINT PRIMARY KEY(`tournamentId`,`userId`)
);
--> statement-breakpoint
ALTER TABLE `tournamentReminders` ADD CONSTRAINT `tournamentReminders_tournamentId_tournaments_id_fkey` FOREIGN KEY (`tournamentId`) REFERENCES `tournaments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentReminders` ADD CONSTRAINT `tournamentReminders_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the tournament reminders gives the user group
-- the permission here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentRemind', `id` FROM `permissionGroups` WHERE `name` = 'user';
