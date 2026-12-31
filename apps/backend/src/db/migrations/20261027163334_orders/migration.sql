-- no route ever wrote the order tables, nothing is lost
DELETE FROM `orderItems`;--> statement-breakpoint
DELETE FROM `orders`;--> statement-breakpoint
DELETE FROM `itemGroupAssociations`;--> statement-breakpoint
DELETE FROM `itemGroups`;--> statement-breakpoint
DELETE FROM `items`;--> statement-breakpoint
DELETE FROM `paymentMethods`;--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` DROP CONSTRAINT `itemGroupAssociations_itemId_items_id_fk`;--> statement-breakpoint
DROP INDEX `itemGroupAssociations_itemId_items_id_fk` ON `itemGroupAssociations`--> statement-breakpoint
-- the index paymentMethodId serves this key, so there is no index of the key's own name to drop
ALTER TABLE `orders` DROP CONSTRAINT `orders_paymentMethodId_paymentMethods_id_fk`;--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `paymentMethodId` int NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `status` enum('ordered','ready','done','rejected','canceled') DEFAULT 'ordered' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `isLocked` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` MODIFY COLUMN `isPaid` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` ADD `quantity` int DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `itemGroups` ADD `isActive` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `itemGroups` ADD `imageId` int;--> statement-breakpoint
ALTER TABLE `items` ADD `stock` int;--> statement-breakpoint
ALTER TABLE `items` ADD `isActive` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `items` ADD `imageId` int;--> statement-breakpoint
ALTER TABLE `orderItems` ADD `name` varchar(191) NOT NULL;--> statement-breakpoint
ALTER TABLE `orderItems` ADD `contents` json;--> statement-breakpoint
ALTER TABLE `orders` ADD `note` varchar(191) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `orders` ADD `statusChangedAt` datetime NOT NULL;--> statement-breakpoint
ALTER TABLE `paymentMethods` ADD `isActive` boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` ADD PRIMARY KEY (`itemGroupId`,`itemId`);--> statement-breakpoint
CREATE INDEX `itemGroups_imageId_idx` ON `itemGroups` (`imageId`);--> statement-breakpoint
CREATE INDEX `items_imageId_idx` ON `items` (`imageId`);--> statement-breakpoint
CREATE INDEX `orders_userId_idx` ON `orders` (`userId`);--> statement-breakpoint
CREATE INDEX `orders_status_idx` ON `orders` (`status`);--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` ADD CONSTRAINT `itemGroupAssociations_itemId_items_id_fkey` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `itemGroups` ADD CONSTRAINT `itemGroups_imageId_files_id_fkey` FOREIGN KEY (`imageId`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `items` ADD CONSTRAINT `items_imageId_files_id_fkey` FOREIGN KEY (`imageId`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_paymentMethodId_paymentMethods_id_fkey` FOREIGN KEY (`paymentMethodId`) REFERENCES `paymentMethods`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `itemGroups` DROP COLUMN `filePath`;--> statement-breakpoint
ALTER TABLE `items` DROP COLUMN `filePath`;--> statement-breakpoint
ALTER TABLE `items` DROP COLUMN `quantity`;--> statement-breakpoint
ALTER TABLE `orders` DROP COLUMN `description`;--> statement-breakpoint
ALTER TABLE `paymentMethods` DROP COLUMN `active`;--> statement-breakpoint
-- attendees cancel their orders, they don't delete them
DELETE FROM `permissions` WHERE `name` = 'ordersDelete';