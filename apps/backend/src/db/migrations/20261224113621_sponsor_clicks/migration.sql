CREATE TABLE `sponsorClicks` (
	`sponsorId` int PRIMARY KEY,
	`count` int NOT NULL
);
--> statement-breakpoint
ALTER TABLE `sponsorClicks` ADD CONSTRAINT `sponsorClicks_sponsorId_sponsors_id_fkey` FOREIGN KEY (`sponsorId`) REFERENCES `sponsors`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;