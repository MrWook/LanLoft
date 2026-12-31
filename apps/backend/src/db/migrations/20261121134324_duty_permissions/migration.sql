-- the seed runs only on an empty database, so a database seeded before the duty rota gives the user group the view here; planning a shift stays with the admins
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'dutyList', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the duty rota entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 34, 'duty', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
