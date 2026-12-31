-- An admin takes a team out of a running Swiss tournament; existing databases grant the route like the seed does
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'tournamentTeamWithdraw', `id` FROM `permissionGroups` WHERE `name` IN ('tournaments', 'admin');
