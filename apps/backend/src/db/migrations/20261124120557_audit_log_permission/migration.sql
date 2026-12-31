-- the seed runs only on an empty database, so a database seeded before the audit log gives the admin group the reading here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'auditLogList', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
-- the audit log entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 38, 'auditLog', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
