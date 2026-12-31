CREATE TABLE `pushSubscriptions` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`userId` int NOT NULL,
	`endpoint` varchar(512) NOT NULL,
	`p256dh` varchar(191) NOT NULL,
	`auth` varchar(191) NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `pushSubscriptions_endpoint_unique` UNIQUE INDEX(`endpoint`),
	-- drizzle-kit generates inline foreign keys without their actions, which the snapshot holds
	CONSTRAINT `pushSubscriptions_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `pushSubscriptions_userId_idx` ON `pushSubscriptions` (`userId`);