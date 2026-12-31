ALTER TABLE `auditLog` ADD `viewAsGroupId` int;--> statement-breakpoint
ALTER TABLE `auditLog` ADD CONSTRAINT `auditLog_viewAsGroupId_permissionGroups_id_fkey` FOREIGN KEY (`viewAsGroupId`) REFERENCES `permissionGroups`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'viewAsGroup', `id` FROM `permissionGroups` WHERE `name` IN ('admin');
