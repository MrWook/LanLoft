CREATE TABLE `tournamentMatchTeams` (
	`matchId` int NOT NULL,
	`teamId` int NOT NULL,
	`slot` int NOT NULL,
	`score` int,
	`rank` int,
	CONSTRAINT PRIMARY KEY(`matchId`,`teamId`)
);
--> statement-breakpoint
CREATE TABLE `tournamentMatches` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`tournamentId` int NOT NULL,
	`stage` enum('bracket','losers','grandFinal','thirdPlace','placement','group','playoffs','round') NOT NULL,
	`group` int,
	`round` int NOT NULL,
	`position` int NOT NULL,
	`status` enum('pending','ready','reported','disputed','done') NOT NULL,
	`isBye` boolean NOT NULL DEFAULT false,
	`nextMatchId` int,
	`nextSlot` int,
	`loserNextMatchId` int,
	`loserNextSlot` int,
	`placeFrom` int,
	`reportedByTeamId` int,
	`reportedAt` datetime,
	`finishedAt` datetime,
	`gameServerId` int
);
--> statement-breakpoint
CREATE TABLE `tournamentTeamMembers` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`tournamentId` int NOT NULL,
	`teamId` int NOT NULL,
	`userId` int,
	`guestName` varchar(64),
	`isCaptain` boolean NOT NULL DEFAULT false,
	`joinedAt` datetime NOT NULL,
	CONSTRAINT `tournamentTeamMembers_tournamentId_userId_unique` UNIQUE INDEX(`tournamentId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `tournamentTeams` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`tournamentId` int NOT NULL,
	`name` varchar(64) NOT NULL,
	`seed` int,
	`status` enum('registered','checkedIn','playing','notStarted') NOT NULL DEFAULT 'registered',
	`createdAt` datetime NOT NULL,
	CONSTRAINT `tournamentTeams_tournamentId_name_unique` UNIQUE INDEX(`tournamentId`,`name`)
);
--> statement-breakpoint
CREATE TABLE `tournaments` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(191) NOT NULL,
	`gameName` varchar(191),
	`mode` enum('singleElimination','placementElimination','doubleElimination','groupsPlayoffs','ffaRankPoints','ffaScore','roundRobin') NOT NULL,
	`status` enum('draft','registration','checkIn','running','done') NOT NULL DEFAULT 'draft',
	`teamSize` int NOT NULL,
	`minTeamSize` int NOT NULL,
	`maxTeams` int,
	`startsAt` datetime NOT NULL,
	`description` text NOT NULL,
	`rules` text NOT NULL,
	`settings` text NOT NULL,
	`createdAt` datetime NOT NULL
);
--> statement-breakpoint
CREATE INDEX `tournamentMatches_tournamentId_stage_group_round_position_idx` ON `tournamentMatches` (`tournamentId`,`stage`,`group`,`round`,`position`);--> statement-breakpoint
CREATE INDEX `tournamentTeamMembers_teamId_idx` ON `tournamentTeamMembers` (`teamId`);--> statement-breakpoint
CREATE INDEX `tournaments_status_idx` ON `tournaments` (`status`);--> statement-breakpoint
ALTER TABLE `tournamentMatchTeams` ADD CONSTRAINT `tournamentMatchTeams_matchId_tournamentMatches_id_fkey` FOREIGN KEY (`matchId`) REFERENCES `tournamentMatches`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatchTeams` ADD CONSTRAINT `tournamentMatchTeams_teamId_tournamentTeams_id_fkey` FOREIGN KEY (`teamId`) REFERENCES `tournamentTeams`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatches` ADD CONSTRAINT `tournamentMatches_tournamentId_tournaments_id_fkey` FOREIGN KEY (`tournamentId`) REFERENCES `tournaments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatches` ADD CONSTRAINT `tournamentMatches_nextMatchId_tournamentMatches_id_fkey` FOREIGN KEY (`nextMatchId`) REFERENCES `tournamentMatches`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatches` ADD CONSTRAINT `tournamentMatches_loserNextMatchId_tournamentMatches_id_fkey` FOREIGN KEY (`loserNextMatchId`) REFERENCES `tournamentMatches`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatches` ADD CONSTRAINT `tournamentMatches_reportedByTeamId_tournamentTeams_id_fkey` FOREIGN KEY (`reportedByTeamId`) REFERENCES `tournamentTeams`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentMatches` ADD CONSTRAINT `tournamentMatches_gameServerId_gameServers_id_fkey` FOREIGN KEY (`gameServerId`) REFERENCES `gameServers`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentTeamMembers` ADD CONSTRAINT `tournamentTeamMembers_tournamentId_tournaments_id_fkey` FOREIGN KEY (`tournamentId`) REFERENCES `tournaments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentTeamMembers` ADD CONSTRAINT `tournamentTeamMembers_teamId_tournamentTeams_id_fkey` FOREIGN KEY (`teamId`) REFERENCES `tournamentTeams`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentTeamMembers` ADD CONSTRAINT `tournamentTeamMembers_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournamentTeams` ADD CONSTRAINT `tournamentTeams_tournamentId_tournaments_id_fkey` FOREIGN KEY (`tournamentId`) REFERENCES `tournaments`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `tournaments` ADD CONSTRAINT `tournaments_gameName_games_name_fkey` FOREIGN KEY (`gameName`) REFERENCES `games`(`name`) ON DELETE SET NULL ON UPDATE CASCADE;--> statement-breakpoint
-- attendees sign up, play and report themselves; a fresh database has no permission groups yet, as the migrations run before the seed, which grants them there
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTeamJoin', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentLeave', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentCheckIn', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTeamRename', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTeamKick', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentConfirmResult', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentDisputeResult', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the menu entry was inactive as long as there was no tournament page
UPDATE `menu` SET `isActive` = true WHERE `titleKey` = 'tournaments';