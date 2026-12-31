ALTER TABLE `feedback` ADD `handledAt` datetime;--> statement-breakpoint
-- INSERT IGNORE: a row that exists stays. A fresh database has no groups yet when this runs, so the select finds none and
-- the seed grants the permission
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'feedbackHandle', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');
