INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'simulationStatus', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'simulationStart', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'simulationStop', `id` FROM `permissionGroups` WHERE `name` = 'admin';
