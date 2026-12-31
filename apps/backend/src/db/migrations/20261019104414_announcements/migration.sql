CREATE TABLE `announcements` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`message` varchar(280) NOT NULL,
	`createdAt` datetime NOT NULL
);
--> statement-breakpoint
CREATE INDEX `announcements_createdAt_idx` ON `announcements` (`createdAt`);