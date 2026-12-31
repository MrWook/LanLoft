CREATE TABLE `etiPlayerLinks` (
	`source` enum('eti','lanServer') NOT NULL,
	`sourceKey` varchar(191) NOT NULL,
	`userId` int NOT NULL,
	`linkedAt` datetime NOT NULL,
	CONSTRAINT PRIMARY KEY(`source`,`sourceKey`)
);
--> statement-breakpoint
CREATE INDEX `etiPlayerLinksUser` ON `etiPlayerLinks` (`userId`);--> statement-breakpoint
ALTER TABLE `etiPlayerLinks` ADD CONSTRAINT `etiPlayerLinks_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;