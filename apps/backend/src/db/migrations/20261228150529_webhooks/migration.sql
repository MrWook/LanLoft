CREATE TABLE `webhookDeliveries` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`webhookId` int NOT NULL,
	`event` enum('announcement','tournamentFinished') NOT NULL,
	`payload` text NOT NULL,
	`attempts` int NOT NULL DEFAULT 0,
	`rateLimits` int NOT NULL DEFAULT 0,
	`nextAttemptAt` datetime NOT NULL,
	`lastError` varchar(255),
	`createdAt` datetime NOT NULL
);
--> statement-breakpoint
CREATE TABLE `webhooks` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(64) NOT NULL,
	`url` varchar(512) NOT NULL,
	`format` enum('json','discord') NOT NULL,
	`events` varchar(64) NOT NULL,
	`isActive` boolean NOT NULL
);
--> statement-breakpoint
CREATE INDEX `webhookDeliveries_nextAttemptAt_idx` ON `webhookDeliveries` (`nextAttemptAt`);--> statement-breakpoint
ALTER TABLE `webhookDeliveries` ADD CONSTRAINT `webhookDeliveries_webhookId_webhooks_id_fkey` FOREIGN KEY (`webhookId`) REFERENCES `webhooks`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;--> statement-breakpoint
-- INSERT IGNORE: a row that exists stays. A fresh database has no groups yet when this runs, so the select finds none and
-- the seed grants the permissions
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'settingsWebhooksList', `id` FROM `permissionGroups` WHERE `name` = 'admin';--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'settingsWebhooksEdit', `id` FROM `permissionGroups` WHERE `name` = 'admin';
