CREATE TABLE `discounts` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(191) NOT NULL,
	`kind` enum('percent','fixedPrice') NOT NULL,
	`value` int NOT NULL,
	`startsAt` datetime NOT NULL,
	`endsAt` datetime NOT NULL,
	`dailyFrom` varchar(5),
	`dailyUntil` varchar(5),
	`isActive` boolean NOT NULL DEFAULT true
);
--> statement-breakpoint
CREATE TABLE `discountTargets` (
	`discountId` int NOT NULL,
	`kind` enum('item','itemGroup','itemTag') NOT NULL,
	`targetId` int NOT NULL,
	CONSTRAINT PRIMARY KEY(`discountId`,`kind`,`targetId`)
);
--> statement-breakpoint
ALTER TABLE `orderItems` ADD `listPrice` int NOT NULL;--> statement-breakpoint
UPDATE `orderItems` SET `listPrice` = `price`;--> statement-breakpoint
ALTER TABLE `orderItems` ADD `discountId` int;--> statement-breakpoint
CREATE INDEX `discountId` ON `orderItems` (`discountId`);--> statement-breakpoint
ALTER TABLE `discountTargets` ADD CONSTRAINT `discountTargets_discountId_discounts_id_fkey` FOREIGN KEY (`discountId`) REFERENCES `discounts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;--> statement-breakpoint
ALTER TABLE `orderItems` ADD CONSTRAINT `orderItems_discountId_discounts_id_fkey` FOREIGN KEY (`discountId`) REFERENCES `discounts`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;