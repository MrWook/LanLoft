ALTER TABLE `dutyShifts` ADD `offeredAt` datetime;--> statement-breakpoint
-- the seed runs only on an empty database, so a database seeded before the swaps gives every group that lists the duty rota the new permissions here
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutyOffer', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyList';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutyWithdraw', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyList';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`,`permissionGroupId`) SELECT 'dutyTake', `permissionGroupId` FROM `permissions` WHERE `name` = 'dutyList';
