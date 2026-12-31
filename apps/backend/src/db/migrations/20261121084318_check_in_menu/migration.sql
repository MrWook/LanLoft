-- the entrance desk page. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 30, 'checkIn', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
