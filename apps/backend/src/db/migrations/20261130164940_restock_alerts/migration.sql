ALTER TABLE `items` ADD `minStock` int;--> statement-breakpoint
ALTER TABLE `items` ADD `restockAlertedAt` datetime;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the shopping list gives the permissions to the groups that run the kiosk here
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT `permissionNames`.`name`, `permissionGroups`.`id` FROM `permissionGroups` CROSS JOIN (SELECT 'ordersShoppingList' AS `name` UNION ALL SELECT 'ordersRestock') AS `permissionNames` WHERE `permissionGroups`.`name` IN ('orders', 'admin');