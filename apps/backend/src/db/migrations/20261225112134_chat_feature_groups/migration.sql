CREATE TABLE `chatGroupLeaves` (
	`conversationId` int NOT NULL,
	`userId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`conversationId`,`userId`)
);
--> statement-breakpoint
ALTER TABLE `chatGroupLeaves` ADD CONSTRAINT `chatGroupLeaves_conversationId_chatConversations_id_fkey` FOREIGN KEY (`conversationId`) REFERENCES `chatConversations`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `chatGroupLeaves` ADD CONSTRAINT `chatGroupLeaves_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
--> statement-breakpoint
-- the settings route only updates the settings that exist, so a database seeded before the chat groups of teams and
-- game searches gets the switch here. A fresh database has no settings yet, as the migrations run before the seed,
-- which adds it there: this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'chatFeatureGroups', 'false' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
