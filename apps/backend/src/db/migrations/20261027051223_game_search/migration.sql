-- no route ever wrote the game search tables, nothing is lost
DELETE FROM `gameSearchUsers`;--> statement-breakpoint
DELETE FROM `gameSearch`;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` DROP CONSTRAINT `gameSearchUsers_userId_users_id_fk`;--> statement-breakpoint
DROP INDEX `gameSearchUsers_userId_users_id_fk` ON `gameSearchUsers`--> statement-breakpoint
ALTER TABLE `gameSearchUsers` DROP CONSTRAINT `gameSearchUsers_gameSearchId_gameSearch_id_fk`;--> statement-breakpoint
DROP INDEX `gameSearchUsers_gameSearchId_gameSearch_id_fk` ON `gameSearchUsers`--> statement-breakpoint
ALTER TABLE `gameSearch` MODIFY COLUMN `status` enum('open','running','done') DEFAULT 'open' NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD `gameName` varchar(191) NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD `note` varchar(191) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD `creatorUserId` int NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD `createdAt` datetime NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD `statusChangedAt` datetime NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD `joinedAt` datetime NOT NULL;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD PRIMARY KEY (`gameSearchId`,`userId`);--> statement-breakpoint
CREATE INDEX `gameSearch_status_idx` ON `gameSearch` (`status`);--> statement-breakpoint
ALTER TABLE `gameSearch` ADD CONSTRAINT `gameSearch_gameName_games_name_fkey` FOREIGN KEY (`gameName`) REFERENCES `games`(`name`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `gameSearch` ADD CONSTRAINT `gameSearch_creatorUserId_users_id_fkey` FOREIGN KEY (`creatorUserId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD CONSTRAINT `gameSearchUsers_gameSearchId_gameSearch_id_fkey` FOREIGN KEY (`gameSearchId`) REFERENCES `gameSearch`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD CONSTRAINT `gameSearchUsers_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `gameSearch` DROP COLUMN `name`;--> statement-breakpoint
ALTER TABLE `gameSearch` DROP COLUMN `map`;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` DROP COLUMN `creator`;