CREATE TABLE `chatPins` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`conversationId` int NOT NULL,
	`messageId` int NOT NULL,
	`pinnedBy` int,
	`pinnedAt` datetime NOT NULL,
	CONSTRAINT `messageId_unique` UNIQUE INDEX(`messageId`)
);
--> statement-breakpoint
ALTER TABLE `chatPins` ADD CONSTRAINT `chatPins_conversationId_chatConversations_id_fkey` FOREIGN KEY (`conversationId`) REFERENCES `chatConversations`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatPins` ADD CONSTRAINT `chatPins_messageId_chatMessages_id_fkey` FOREIGN KEY (`messageId`) REFERENCES `chatMessages`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatPins` ADD CONSTRAINT `chatPins_pinnedBy_users_id_fkey` FOREIGN KEY (`pinnedBy`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;