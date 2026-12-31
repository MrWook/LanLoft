ALTER TABLE `helpDeskTickets` ADD `queuedAt` datetime;--> statement-breakpoint
ALTER TABLE `helpDeskTickets` ADD `reminderStage` tinyint DEFAULT 0 NOT NULL;--> statement-breakpoint
UPDATE `helpDeskTickets` SET `queuedAt` = `createdAt`;--> statement-breakpoint
ALTER TABLE `helpDeskTickets` MODIFY `queuedAt` datetime NOT NULL;--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'helpDeskReminderMinutes', '10' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
