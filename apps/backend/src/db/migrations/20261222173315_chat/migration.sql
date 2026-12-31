CREATE TABLE `chatBlocks` (
	`blockerId` int NOT NULL,
	`blockedId` int NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT PRIMARY KEY(`blockerId`,`blockedId`)
);
--> statement-breakpoint
CREATE TABLE `chatConversations` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`kind` enum('room','group','direct') NOT NULL,
	`name` varchar(64),
	`position` int,
	`ownerId` int,
	`directKey` varchar(32),
	`createdAt` datetime NOT NULL,
	`lastMessageId` int,
	`ownerFeature` varchar(32),
	`ownerFeatureId` int,
	CONSTRAINT `directKey_unique` UNIQUE INDEX(`directKey`)
);
--> statement-breakpoint
CREATE TABLE `chatMembers` (
	`conversationId` int NOT NULL,
	`userId` int NOT NULL,
	`lastReadMessageId` int,
	`joinedAt` datetime NOT NULL,
	CONSTRAINT PRIMARY KEY(`conversationId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `chatMentions` (
	`messageId` int NOT NULL,
	`userId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`messageId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `chatMessages` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`conversationId` int NOT NULL,
	`authorId` int NOT NULL,
	`body` varchar(4000) NOT NULL,
	`createdAt` datetime NOT NULL,
	`editedAt` datetime,
	`deletedAt` datetime,
	`replyToMessageId` int
);
--> statement-breakpoint
CREATE TABLE `chatReactions` (
	`messageId` int NOT NULL,
	`userId` int NOT NULL,
	`emoji` varchar(32) COLLATE utf8mb4_bin NOT NULL,
	CONSTRAINT PRIMARY KEY(`messageId`,`userId`,`emoji`)
);
--> statement-breakpoint
CREATE INDEX `chatMentions_userId_messageId_idx` ON `chatMentions` (`userId`,`messageId`);--> statement-breakpoint
CREATE INDEX `chatMessages_conversationId_id_idx` ON `chatMessages` (`conversationId`,`id`);--> statement-breakpoint
ALTER TABLE `chatBlocks` ADD CONSTRAINT `chatBlocks_blockerId_users_id_fkey` FOREIGN KEY (`blockerId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatBlocks` ADD CONSTRAINT `chatBlocks_blockedId_users_id_fkey` FOREIGN KEY (`blockedId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatConversations` ADD CONSTRAINT `chatConversations_ownerId_users_id_fkey` FOREIGN KEY (`ownerId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMembers` ADD CONSTRAINT `chatMembers_conversationId_chatConversations_id_fkey` FOREIGN KEY (`conversationId`) REFERENCES `chatConversations`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMembers` ADD CONSTRAINT `chatMembers_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMentions` ADD CONSTRAINT `chatMentions_messageId_chatMessages_id_fkey` FOREIGN KEY (`messageId`) REFERENCES `chatMessages`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMentions` ADD CONSTRAINT `chatMentions_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMessages` ADD CONSTRAINT `chatMessages_conversationId_chatConversations_id_fkey` FOREIGN KEY (`conversationId`) REFERENCES `chatConversations`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatMessages` ADD CONSTRAINT `chatMessages_authorId_users_id_fkey` FOREIGN KEY (`authorId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatReactions` ADD CONSTRAINT `chatReactions_messageId_chatMessages_id_fkey` FOREIGN KEY (`messageId`) REFERENCES `chatMessages`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatReactions` ADD CONSTRAINT `chatReactions_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
--> statement-breakpoint
-- INSERT IGNORE: a row that exists stays. A fresh database has no groups or settings yet when this runs, so the selects
-- find none and the seed writes the rows instead.
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'chatList', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'chatWrite', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'chatBlocks', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'chatRoomsManage', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'chatModerate', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 45, 'chat', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 46, 'chatRooms', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT INTO `chatConversations` (`kind`, `name`, `position`, `createdAt`) SELECT 'room', 'general', 0, UTC_TIMESTAMP() FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`) AND NOT EXISTS (SELECT 1 FROM `chatConversations`);
