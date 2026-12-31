ALTER TABLE `users` ADD `doNotDisturbUntil` datetime;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the do not disturb gives the user group the permission here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'doNotDisturb', `id` FROM `permissionGroups` WHERE `name` = 'user';
