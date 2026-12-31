ALTER TABLE `tournaments` ADD `streamMatchId` int;--> statement-breakpoint
ALTER TABLE `tournaments` ADD CONSTRAINT `tournaments_streamMatchId_tournamentMatches_id_fkey` FOREIGN KEY (`streamMatchId`) REFERENCES `tournamentMatches`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentStreamMatch', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
