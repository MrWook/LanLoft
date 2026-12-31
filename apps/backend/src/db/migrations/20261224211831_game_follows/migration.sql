CREATE TABLE `gameFollows` (
	`userId` int NOT NULL,
	`gameName` varchar(191) NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT PRIMARY KEY(`userId`,`gameName`)
);
--> statement-breakpoint
ALTER TABLE `gameFollows` ADD CONSTRAINT `gameFollows_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `gameFollows` ADD CONSTRAINT `gameFollows_gameName_games_name_fkey` FOREIGN KEY (`gameName`) REFERENCES `games`(`name`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the game follows gives the user group their permission here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'gameFollow', `id` FROM `permissionGroups` WHERE `name` = 'user';
