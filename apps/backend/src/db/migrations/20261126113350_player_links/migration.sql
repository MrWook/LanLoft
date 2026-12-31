-- the seed runs only on an empty database, so a database seeded before the links gives the users their claim here
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'playingClaim', `id` FROM `permissionGroups` WHERE `name` = 'user';--> statement-breakpoint
-- the staff group that ends a machine's session also sets and clears its link, like the admin group
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'playingLinkEdit', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');
