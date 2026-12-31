CREATE TABLE `restaurantMenuItems` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`restaurantId` int NOT NULL,
	`name` varchar(191) NOT NULL,
	`price` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `restaurants` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(64) NOT NULL,
	`phone` varchar(32),
	`updatedAt` datetime NOT NULL,
	CONSTRAINT `restaurants_name_unique` UNIQUE INDEX(`name`)
);
--> statement-breakpoint
ALTER TABLE `foodRuns` ADD `restaurantId` int;--> statement-breakpoint
CREATE INDEX `foodRuns_restaurantId_idx` ON `foodRuns` (`restaurantId`);--> statement-breakpoint
CREATE INDEX `restaurantMenuItems_restaurantId_idx` ON `restaurantMenuItems` (`restaurantId`);--> statement-breakpoint
ALTER TABLE `foodRuns` ADD CONSTRAINT `foodRuns_restaurantId_restaurants_id_fkey` FOREIGN KEY (`restaurantId`) REFERENCES `restaurants`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `restaurantMenuItems` ADD CONSTRAINT `restaurantMenuItems_restaurantId_restaurants_id_fkey` FOREIGN KEY (`restaurantId`) REFERENCES `restaurants`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- whoever may start food runs may save a restaurant from one, so every group that holds foodRunsHost gets the saving
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'foodRunsRestaurantSave', `permissionGroupId` FROM `permissions` WHERE `name` = 'foodRunsHost';--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the restaurants gives the groups the managing here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'restaurantsManage', `id` FROM `permissionGroups` WHERE `name` IN ('orders', 'admin');--> statement-breakpoint
-- the restaurants entry of the menu. A fresh database gets it from the seed, which runs only while the settings are empty
INSERT IGNORE INTO `menu` (`id`, `titleKey`, `isActive`) SELECT 42, 'restaurants', true FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
