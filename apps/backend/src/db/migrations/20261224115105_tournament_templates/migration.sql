CREATE TABLE `tournamentTemplates` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(191) NOT NULL,
	`gameName` varchar(191),
	`mode` enum('singleElimination','placementElimination','doubleElimination','groupsPlayoffs','ffaRankPoints','ffaScore','roundRobin') NOT NULL,
	`teamSize` int NOT NULL,
	`minTeamSize` int NOT NULL,
	`maxTeams` int,
	`description` text NOT NULL,
	`rules` text NOT NULL,
	`settings` text NOT NULL,
	`startOffsetMinutes` int,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `tournamentTemplates_name_unique` UNIQUE INDEX(`name`)
);
--> statement-breakpoint
ALTER TABLE `tournamentTemplates` ADD CONSTRAINT `tournamentTemplates_gameName_games_name_fkey` FOREIGN KEY (`gameName`) REFERENCES `games`(`name`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTemplateList', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTemplateCreate', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTemplateEdit', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTemplateRemove', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
