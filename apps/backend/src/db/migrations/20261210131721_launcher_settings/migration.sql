CREATE TABLE `launcherSettings` (
	`key` varchar(64) PRIMARY KEY,
	`value` varchar(1000) NOT NULL,
	`position` int NOT NULL
);
--> statement-breakpoint
-- A database seeded before the launcher settings gets them here, as the seed runs only while the settings are empty. A
-- fresh database has no settings yet, as the migrations run before the seed, which inserts them there: this must not
-- insert into it.
INSERT IGNORE INTO `launcherSettings` (`key`, `value`, `position`)
SELECT `key`, `value`, `position` FROM (
  SELECT 'lan_title' AS `key`, 'My LAN Party' AS `value`, 0 AS `position`
  UNION ALL SELECT 'lan_id', 'mlp', 1
  UNION ALL SELECT 'lan_url', 'http://launcher.lan', 2
  UNION ALL SELECT 'force_lan_mode', '1', 3
  UNION ALL SELECT 'force_http_only', '0', 4
  UNION ALL SELECT 'primary_color', '#dd9e22', 5
  UNION ALL SELECT 'motd', 'Have fun! Contact @Admin if you have technical issues', 6
  UNION ALL SELECT 'lan_server', '1', 7
  UNION ALL SELECT 'stats_url', 'http://launcher.lan/api/gaming/playing/eti', 8
) AS `launcher` WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
-- INSERT IGNORE: a row that exists stays. A fresh database has no groups yet when this runs, so the select finds none and
-- the seed grants the permissions
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'launcherSettingsList', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'launcherSettingsEdit', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
-- the seed runs only on an empty database, so the menu entry is inserted into a filled one only
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 44, 'launcher', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
