-- INSERT IGNORE: a row that exists stays. Whoever may write an announcement may change one that waits, as with the
-- delete; a fresh database has no permissions yet when this runs, so the seed grants it
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'announcementsScheduledEdit', `permissionGroupId` FROM `permissions` WHERE `name` = 'announcementsCreate';
