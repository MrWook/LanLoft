CREATE TABLE `gameSearch` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`map` varchar(191) NOT NULL,
	`maxPlayers` int NOT NULL,
	`status` enum('open','running','done'),
	CONSTRAINT `gameSearch_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gameSearchUsers` (
	`userId` int NOT NULL,
	`gameSearchId` int NOT NULL,
	`creator` boolean NOT NULL
);
--> statement-breakpoint
CREATE TABLE `gameServers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`gamedigId` varchar(191) NOT NULL,
	`ip` varchar(191) NOT NULL,
	`port` varchar(5) NOT NULL,
	`customServer` boolean NOT NULL DEFAULT false,
	CONSTRAINT `gameServers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `gameServerInfo` (
	`serverId` int NOT NULL,
	`name` varchar(191) NOT NULL,
	`map` varchar(191) NOT NULL,
	`maxPlayers` int NOT NULL,
	`players` longtext,
	`bots` longtext
);
--> statement-breakpoint
CREATE TABLE `downloads` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`fileId` int NOT NULL,
	`imageId` int NOT NULL,
	CONSTRAINT `downloads_id` PRIMARY KEY(`id`),
	CONSTRAINT `downloads_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ip` varchar(45) NOT NULL,
	`username` varchar(191) NOT NULL,
	`feedback` mediumtext NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `feedback_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `files` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`filePath` varchar(191) NOT NULL,
	CONSTRAINT `files_id` PRIMARY KEY(`id`),
	CONSTRAINT `files_name_unique` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `gameInformation` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`slug` varchar(191) NOT NULL,
	`content` longtext NOT NULL DEFAULT '',
	`language` varchar(4) NOT NULL DEFAULT '',
	CONSTRAINT `gameInformation_id` PRIMARY KEY(`id`),
	CONSTRAINT `gameInformation_slug_unique` UNIQUE(`slug`),
	CONSTRAINT `uniqueSlugLanguage` UNIQUE(`slug`,`language`)
);
--> statement-breakpoint
CREATE TABLE `games` (
	`name` varchar(191) NOT NULL,
	`gamedigId` varchar(191),
	`etiId` varchar(191),
	CONSTRAINT `games_name` PRIMARY KEY(`name`)
);
--> statement-breakpoint
CREATE TABLE `lists` (
	`id` int AUTO_INCREMENT NOT NULL,
	`status` enum('rule','game'),
	`text` varchar(191) NOT NULL,
	`language` varchar(4) NOT NULL DEFAULT '',
	CONSTRAINT `lists_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `markupContent` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL DEFAULT '',
	`language` varchar(4) NOT NULL DEFAULT '',
	`content` longtext NOT NULL DEFAULT '',
	CONSTRAINT `markupContent_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `menu` (
	`id` int AUTO_INCREMENT NOT NULL,
	`titleKey` varchar(191) NOT NULL,
	`isActive` boolean NOT NULL,
	CONSTRAINT `menu_id` PRIMARY KEY(`id`),
	CONSTRAINT `menu_titleKey_unique` UNIQUE(`titleKey`)
);
--> statement-breakpoint
CREATE TABLE `playing` (
	`hash` varchar(191) NOT NULL,
	`ip` varchar(45) NOT NULL,
	`player` varchar(191) NOT NULL,
	`etiGameId` varchar(191) NOT NULL,
	CONSTRAINT `playing_hash` PRIMARY KEY(`hash`)
);
--> statement-breakpoint
CREATE TABLE `seating` (
	`id` int AUTO_INCREMENT NOT NULL,
	`h` int NOT NULL,
	`w` int NOT NULL,
	`maxH` int NOT NULL,
	`maxW` int NOT NULL,
	`minH` int NOT NULL,
	`minW` int NOT NULL,
	`x` int NOT NULL,
	`y` int NOT NULL,
	`type` varchar(191) NOT NULL,
	`status` varchar(191),
	`rotation` varchar(191),
	`userId` int,
	CONSTRAINT `seating_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`name` varchar(191) NOT NULL,
	`value` mediumtext NOT NULL,
	CONSTRAINT `settings_name` PRIMARY KEY(`name`)
);
--> statement-breakpoint
CREATE TABLE `timetable` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(191) NOT NULL,
	`details` longtext DEFAULT 'NULL',
	`start` datetime NOT NULL,
	`end` datetime NOT NULL,
	CONSTRAINT `timetable_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `itemGroupAssociations` (
	`itemId` int NOT NULL,
	`itemGroupId` int NOT NULL
);
--> statement-breakpoint
CREATE TABLE `itemGroups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`filePath` varchar(191),
	`price` int NOT NULL,
	`description` text NOT NULL,
	CONSTRAINT `itemGroups_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`filePath` varchar(191),
	`price` int NOT NULL,
	`quantity` int,
	`description` text NOT NULL,
	CONSTRAINT `items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orderItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`orderId` int NOT NULL,
	`itemId` int,
	`itemGroupId` int,
	`quantity` int NOT NULL,
	`price` int NOT NULL,
	CONSTRAINT `orderItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int,
	`paymentMethodId` int,
	`status` enum('ordered','ready','done','rejected','canceled'),
	`isLocked` boolean NOT NULL,
	`isPaid` boolean NOT NULL,
	`description` text NOT NULL,
	`createdAt` datetime NOT NULL,
	CONSTRAINT `orders_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `paymentMethods` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`active` boolean NOT NULL,
	CONSTRAINT `paymentMethods_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `permissionGroups` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	CONSTRAINT `permissionGroups_id` PRIMARY KEY(`id`),
	CONSTRAINT `name` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(191) NOT NULL,
	`permissionGroupId` int NOT NULL,
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `routeName` UNIQUE(`name`)
);
--> statement-breakpoint
CREATE TABLE `poll` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(191) NOT NULL,
	`description` text NOT NULL,
	`expires` datetime NOT NULL,
	`createdAt` datetime NOT NULL,
	`multiSelect` boolean DEFAULT false,
	CONSTRAINT `poll_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pollItems` (
	`id` int AUTO_INCREMENT NOT NULL,
	`pollId` int NOT NULL,
	`name` varchar(191) NOT NULL,
	CONSTRAINT `pollItems_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `pollVotes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemId` int NOT NULL,
	`pollId` int NOT NULL,
	`identifier` varchar(191) NOT NULL,
	CONSTRAINT `pollVotes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `routes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`path` varchar(191) NOT NULL,
	`method` varchar(8) NOT NULL,
	`needPermission` boolean NOT NULL DEFAULT false,
	CONSTRAINT `routes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`username` varchar(191) NOT NULL,
	`password` mediumtext NOT NULL,
	`status` enum('registered','active','blocked','deleted'),
	`isSuper` boolean NOT NULL,
	`permissionGroupId` int NOT NULL,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `username` UNIQUE(`username`)
);
--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD CONSTRAINT `gameSearchUsers_userId_users_id_fk` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `gameSearchUsers` ADD CONSTRAINT `gameSearchUsers_gameSearchId_gameSearch_id_fk` FOREIGN KEY (`gameSearchId`) REFERENCES `gameSearch`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `gameServerInfo` ADD CONSTRAINT `gameServerInfo_serverId_gameServers_id_fk` FOREIGN KEY (`serverId`) REFERENCES `gameServers`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `downloads` ADD CONSTRAINT `downloads_fileId_files_id_fk` FOREIGN KEY (`fileId`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `downloads` ADD CONSTRAINT `downloads_imageId_files_id_fk` FOREIGN KEY (`imageId`) REFERENCES `files`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` ADD CONSTRAINT `itemGroupAssociations_itemId_items_id_fk` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `itemGroupAssociations` ADD CONSTRAINT `itemGroupAssociations_itemGroupId_itemGroups_id_fk` FOREIGN KEY (`itemGroupId`) REFERENCES `itemGroups`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orderItems` ADD CONSTRAINT `orderItems_orderId_orders_id_fk` FOREIGN KEY (`orderId`) REFERENCES `orders`(`id`) ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE `orderItems` ADD CONSTRAINT `orderItems_itemId_items_id_fk` FOREIGN KEY (`itemId`) REFERENCES `items`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `orderItems` ADD CONSTRAINT `orderItems_itemGroupId_itemGroups_id_fk` FOREIGN KEY (`itemGroupId`) REFERENCES `itemGroups`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `orders` ADD CONSTRAINT `orders_paymentMethodId_paymentMethods_id_fk` FOREIGN KEY (`paymentMethodId`) REFERENCES `paymentMethods`(`id`) ON DELETE set null ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `permissions` ADD CONSTRAINT `permissions_permissionGroupId_permissionGroups_id_fk` FOREIGN KEY (`permissionGroupId`) REFERENCES `permissionGroups`(`id`) ON DELETE cascade ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `pollItems` ADD CONSTRAINT `pollItems_pollId_poll_id_fk` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD CONSTRAINT `pollVotes_itemId_pollItems_id_fk` FOREIGN KEY (`itemId`) REFERENCES `pollItems`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `pollVotes` ADD CONSTRAINT `pollVotes_pollId_poll_id_fk` FOREIGN KEY (`pollId`) REFERENCES `poll`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_permissionGroupId_permissionGroups_id_fk` FOREIGN KEY (`permissionGroupId`) REFERENCES `permissionGroups`(`id`) ON DELETE restrict ON UPDATE restrict;--> statement-breakpoint
CREATE INDEX `fileId` ON `downloads` (`fileId`);--> statement-breakpoint
CREATE INDEX `imageId` ON `downloads` (`imageId`);--> statement-breakpoint
CREATE INDEX `type` ON `lists` (`status`);--> statement-breakpoint
CREATE INDEX `orderId` ON `orderItems` (`orderId`);--> statement-breakpoint
CREATE INDEX `itemId` ON `orderItems` (`itemId`);--> statement-breakpoint
CREATE INDEX `itemGroupId` ON `orderItems` (`itemGroupId`);--> statement-breakpoint
CREATE INDEX `paymentMethodId` ON `orders` (`paymentMethodId`);--> statement-breakpoint
CREATE INDEX `status` ON `users` (`status`);--> statement-breakpoint
CREATE INDEX `permissionGroupId` ON `users` (`permissionGroupId`);