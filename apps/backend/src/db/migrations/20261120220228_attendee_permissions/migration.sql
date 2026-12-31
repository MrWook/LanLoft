-- the seed runs only on an empty database, so a database seeded before the attendee profiles gives the user group their permissions here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileDetail', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileEdit', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'attendeesList', `id` FROM `permissionGroups` WHERE `name` = 'user';
