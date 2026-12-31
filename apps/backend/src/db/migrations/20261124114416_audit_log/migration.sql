CREATE TABLE `auditLog` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`createdAt` datetime NOT NULL,
	`userId` int,
	`username` varchar(191) NOT NULL,
	`method` varchar(10) NOT NULL,
	`routeName` varchar(191) NOT NULL,
	`url` varchar(255) NOT NULL,
	`scope` varchar(10) NOT NULL,
	`targetId` int,
	`change` mediumtext,
	CONSTRAINT `auditLog_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `auditLog_createdAt_idx` ON `auditLog` (`createdAt`);--> statement-breakpoint
CREATE INDEX `auditLog_username_idx` ON `auditLog` (`username`);--> statement-breakpoint
CREATE INDEX `auditLog_routeName_idx` ON `auditLog` (`routeName`);--> statement-breakpoint
CREATE INDEX `auditLog_targetId_idx` ON `auditLog` (`targetId`);--> statement-breakpoint
CREATE INDEX `auditLog_scope_idx` ON `auditLog` (`scope`);