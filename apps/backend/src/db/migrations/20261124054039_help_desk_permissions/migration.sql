-- the seed runs only on an empty database, so a database seeded before the help desk gives the user group asking for help, seeing their own tickets and closing one here; claiming and the queue stay with the permission groups of the orga
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'helpDeskCreate', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'helpDeskMine', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'helpDeskClose', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the help desk entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 35, 'helpDesk', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
