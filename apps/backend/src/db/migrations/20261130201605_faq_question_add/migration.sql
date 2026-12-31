-- The seed runs only on an empty database, so a database seeded before the FAQ questions gives orga and admin the permission here.
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'faqQuestionAdd', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');
