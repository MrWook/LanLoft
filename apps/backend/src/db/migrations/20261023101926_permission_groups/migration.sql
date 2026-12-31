DROP TABLE `routes`;--> statement-breakpoint
DROP INDEX `routeName` ON `permissions`;--> statement-breakpoint
CREATE UNIQUE INDEX `permissionGroupId_routeName` ON `permissions` (`permissionGroupId`,`name`);--> statement-breakpoint
-- the admin page of the permission groups. A fresh database has no menu yet, as the migrations run before the seed, which
-- adds it there: the seed runs only while the settings are empty, so this must not insert then
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 27, 'permissionGroups', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
