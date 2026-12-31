CREATE TABLE `seatingElements` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`planId` int NOT NULL,
	`kind` enum('table','area','wall') NOT NULL,
	`label` varchar(64) NOT NULL DEFAULT '',
	`x` int NOT NULL,
	`y` int NOT NULL,
	`widthCm` int NOT NULL,
	`depthCm` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `seatingOccupants` (
	`seatId` int PRIMARY KEY,
	`userId` int NOT NULL,
	CONSTRAINT `seatingOccupants_userId_unique` UNIQUE INDEX(`userId`)
);
--> statement-breakpoint
CREATE TABLE `seatingPlans` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(191) NOT NULL,
	`widthCm` int NOT NULL,
	`depthCm` int NOT NULL,
	`isActive` boolean NOT NULL DEFAULT false
);
--> statement-breakpoint
CREATE TABLE `seatingSeats` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`elementId` int NOT NULL,
	`side` enum('top','right','bottom','left') NOT NULL,
	`position` int NOT NULL,
	`label` varchar(16) NOT NULL
);
--> statement-breakpoint
DROP TABLE `seating`;--> statement-breakpoint
CREATE INDEX `seatingElements_planId_idx` ON `seatingElements` (`planId`);--> statement-breakpoint
CREATE INDEX `seatingSeats_elementId_idx` ON `seatingSeats` (`elementId`);--> statement-breakpoint
ALTER TABLE `seatingElements` ADD CONSTRAINT `seatingElements_planId_seatingPlans_id_fkey` FOREIGN KEY (`planId`) REFERENCES `seatingPlans`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `seatingOccupants` ADD CONSTRAINT `seatingOccupants_seatId_seatingSeats_id_fkey` FOREIGN KEY (`seatId`) REFERENCES `seatingSeats`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `seatingOccupants` ADD CONSTRAINT `seatingOccupants_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `seatingSeats` ADD CONSTRAINT `seatingSeats_elementId_seatingElements_id_fkey` FOREIGN KEY (`elementId`) REFERENCES `seatingElements`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- the admin page of the seating plans. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 29, 'seatingAdmin', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
