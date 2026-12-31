-- INSERT IGNORE: a row that exists stays. A fresh database has no groups yet when this runs, so the select finds none and
-- the seed grants the permission
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'downloadsEdit', `id` FROM `permissionGroups` WHERE `name` IN ('content', 'admin');
