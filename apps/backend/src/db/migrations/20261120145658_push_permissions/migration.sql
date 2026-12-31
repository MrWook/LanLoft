-- the seed runs only on an empty database, so a database seeded before the push routes gives the user group their permissions here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profilePushSubscribe', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profilePushUnsubscribe', `id` FROM `permissionGroups` WHERE `name` = 'user';
