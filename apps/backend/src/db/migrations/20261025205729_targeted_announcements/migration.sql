CREATE TABLE `announcementUsers` (
	`announcementId` int NOT NULL,
	`userId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`announcementId`,`userId`),
	-- drizzle-kit generates inline foreign keys without their actions, which the snapshot holds
	CONSTRAINT `announcementUsers_announcementId_announcements_id_fkey` FOREIGN KEY (`announcementId`) REFERENCES `announcements`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
	CONSTRAINT `announcementUsers_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT
);
--> statement-breakpoint
ALTER TABLE `announcements` ADD `isTargeted` boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX `announcementUsers_userId_idx` ON `announcementUsers` (`userId`);--> statement-breakpoint
-- the admin page of the announcements. A fresh database has no menu yet, as the migrations run before the seed, which
-- adds it there: the seed runs only while the settings are empty, so this must not insert then
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 28, 'announcementsAdmin', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
