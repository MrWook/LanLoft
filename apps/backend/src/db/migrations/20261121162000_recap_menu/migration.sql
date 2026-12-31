-- the recap entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 32, 'recap', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
