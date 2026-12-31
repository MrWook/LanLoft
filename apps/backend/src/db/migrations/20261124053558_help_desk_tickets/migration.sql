CREATE TABLE `helpDeskTickets` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`userId` int NOT NULL,
	`category` enum('hardware','network','supplies','other') NOT NULL,
	`text` varchar(500) NOT NULL,
	`seatLabel` varchar(16),
	`createdAt` datetime NOT NULL,
	`claimedByUserId` int,
	`claimedAt` datetime,
	`closedAt` datetime,
	CONSTRAINT `helpDeskTickets_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT,
	CONSTRAINT `helpDeskTickets_claimedByUserId_users_id_fkey` FOREIGN KEY (`claimedByUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `helpDeskTickets_userId_idx` ON `helpDeskTickets` (`userId`);--> statement-breakpoint
CREATE INDEX `helpDeskTickets_claimedByUserId_idx` ON `helpDeskTickets` (`claimedByUserId`);