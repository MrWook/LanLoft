-- the attendee list. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 31, 'attendees', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
