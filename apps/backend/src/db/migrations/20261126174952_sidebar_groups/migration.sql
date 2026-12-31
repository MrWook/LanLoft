-- the sidebar groups party and system. A fresh database gets them from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 40, 'party', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
--> statement-breakpoint
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 41, 'system', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
