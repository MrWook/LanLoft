-- no route wrote votes before, and votes of an anonymous identifier can't be tied to a user
DELETE FROM `pollVotes`;--> statement-breakpoint
UPDATE `poll` SET `multiSelect` = false WHERE `multiSelect` IS NULL;--> statement-breakpoint
ALTER TABLE `pollItems` DROP CONSTRAINT `pollItems_pollId_poll_id_fk`;--> statement-breakpoint
DROP INDEX `pollItems_pollId_poll_id_fk` ON `pollItems`--> statement-breakpoint
ALTER TABLE `pollVotes` DROP CONSTRAINT `pollVotes_itemId_pollItems_id_fk`;--> statement-breakpoint
DROP INDEX `pollVotes_itemId_pollItems_id_fk` ON `pollVotes`--> statement-breakpoint
ALTER TABLE `pollVotes` DROP CONSTRAINT `pollVotes_pollId_poll_id_fk`;--> statement-breakpoint
DROP INDEX `pollVotes_pollId_poll_id_fk` ON `pollVotes`--> statement-breakpoint
ALTER TABLE `poll` MODIFY COLUMN `multiSelect` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD `userId` int NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `pollVotes_itemId_userId_unique` ON `pollVotes` (`itemId`,`userId`);--> statement-breakpoint
CREATE INDEX `pollVotes_pollId_userId_idx` ON `pollVotes` (`pollId`,`userId`);--> statement-breakpoint
ALTER TABLE `pollItems` ADD CONSTRAINT `pollItems_pollId_poll_id_fkey` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD CONSTRAINT `pollVotes_itemId_pollItems_id_fkey` FOREIGN KEY (`itemId`) REFERENCES `pollItems`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD CONSTRAINT `pollVotes_pollId_poll_id_fkey` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD CONSTRAINT `pollVotes_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `pollVotes` DROP COLUMN `identifier`;--> statement-breakpoint
-- attendees vote with their account; a fresh database has no permission groups yet, as the migrations run before the seed, which grants it there
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'pollVote', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the menu entry was inactive as long as there was no poll page
UPDATE `menu` SET `isActive` = true WHERE `titleKey` = 'poll';