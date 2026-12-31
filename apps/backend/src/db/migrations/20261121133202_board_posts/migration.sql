CREATE TABLE `boardPosts` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`userId` int NOT NULL,
	`kind` enum('lost','found','offer','wanted','lend') NOT NULL,
	`title` varchar(80) NOT NULL,
	`body` varchar(1000),
	`resolvedAt` datetime,
	`borrowerUserId` int,
	`lentAt` datetime,
	`createdAt` datetime NOT NULL,
	-- drizzle-kit generates inline foreign keys without their actions, which the snapshot holds
	CONSTRAINT `boardPosts_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
	CONSTRAINT `boardPosts_borrowerUserId_users_id_fkey` FOREIGN KEY (`borrowerUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `boardPosts_userId_idx` ON `boardPosts` (`userId`);--> statement-breakpoint
CREATE INDEX `boardPosts_borrowerUserId_idx` ON `boardPosts` (`borrowerUserId`);