CREATE TABLE `balanceCards` (
	`uid` varchar(64) PRIMARY KEY,
	`userId` int NOT NULL,
	`linkedAt` datetime NOT NULL,
	CONSTRAINT `balanceCards_userId_unique` UNIQUE INDEX(`userId`)
);
--> statement-breakpoint
CREATE TABLE `balanceTransactions` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`userId` int,
	`amount` int NOT NULL,
	`kind` enum('topUp','payout','payment','refund') NOT NULL,
	`orderId` int,
	`createdByUserId` int,
	`createdAt` datetime NOT NULL
);
--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD `kind` enum('manual','balance') DEFAULT 'manual' NOT NULL;--> statement-breakpoint
CREATE INDEX `balanceTransactions_userId_idx` ON `balanceTransactions` (`userId`);--> statement-breakpoint
CREATE INDEX `balanceTransactions_orderId_idx` ON `balanceTransactions` (`orderId`);--> statement-breakpoint
ALTER TABLE `balanceCards` ADD CONSTRAINT `balanceCards_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `balanceTransactions` ADD CONSTRAINT `balanceTransactions_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `balanceTransactions` ADD CONSTRAINT `balanceTransactions_orderId_orders_id_fkey` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `balanceTransactions` ADD CONSTRAINT `balanceTransactions_createdByUserId_users_id_fkey` FOREIGN KEY (`createdByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;