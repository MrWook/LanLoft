INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileExport', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'profileDelete', `id` FROM `permissionGroups` WHERE `name` = 'user';
