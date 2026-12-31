CREATE TABLE `dutyShifts` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`title` varchar(64) NOT NULL,
	`userId` int,
	`start` datetime NOT NULL,
	`end` datetime NOT NULL,
	`note` varchar(255),
	-- drizzle-kit generates inline foreign keys without their actions, which the snapshot holds
	CONSTRAINT `dutyShifts_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `dutyShifts_userId_idx` ON `dutyShifts` (`userId`);--> statement-breakpoint
CREATE INDEX `dutyShifts_start_idx` ON `dutyShifts` (`start`);