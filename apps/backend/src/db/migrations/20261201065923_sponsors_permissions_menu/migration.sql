-- INSERT IGNORE: a row that exists stays. A fresh database has no groups yet when this runs, so the select finds none and
-- the seed grants the permissions
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'sponsorsAdminList', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'sponsorsCreate', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'sponsorsEdit', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'sponsorsDelete', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');--> statement-breakpoint
-- the seed runs only on an empty database, so the menu entry is inserted into a filled one only
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 43, 'sponsorsAdmin', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
