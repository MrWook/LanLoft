CREATE TABLE `dutyShiftSeries` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`title` varchar(64) NOT NULL,
	`note` varchar(255),
	`firstStart` datetime NOT NULL,
	`lastStart` datetime NOT NULL,
	`durationMinutes` int NOT NULL,
	`intervalMinutes` int NOT NULL
);
--> statement-breakpoint
ALTER TABLE `dutyShifts` ADD `seriesId` int;--> statement-breakpoint
CREATE INDEX `dutyShifts_seriesId_idx` ON `dutyShifts` (`seriesId`);--> statement-breakpoint
ALTER TABLE `dutyShifts` ADD CONSTRAINT `dutyShifts_seriesId_dutyShiftSeries_id_fkey` FOREIGN KEY (`seriesId`) REFERENCES `dutyShiftSeries`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the series gives every group that edits the duty rota the new permissions here
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutySeriesCreate', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyEdit';
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutySeriesRemove', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyEdit';
