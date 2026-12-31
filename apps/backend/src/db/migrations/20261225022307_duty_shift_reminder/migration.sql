ALTER TABLE `dutyShifts` ADD `remindedUserId` int;--> statement-breakpoint
ALTER TABLE `dutyShifts` ADD `unheldNotifiedAt` datetime;--> statement-breakpoint
ALTER TABLE `dutyShifts` ADD CONSTRAINT `dutyShifts_remindedUserId_users_id_fkey` FOREIGN KEY (`remindedUserId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'dutyReminderMinutes', '15' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
