-- A row the old defaults left behind would fail the NOT NULL below: a timetable entry without details got the text
-- 'NULL', and a user without a status could not log in, so blocked keeps them out while an admin sees them
UPDATE `timetable` SET `details` = '' WHERE `details` IS NULL OR `details` = 'NULL';--> statement-breakpoint
UPDATE `users` SET `status` = 'blocked' WHERE `status` IS NULL;--> statement-breakpoint
ALTER TABLE `timetable` MODIFY COLUMN `details` longtext DEFAULT ('') NOT NULL;--> statement-breakpoint
ALTER TABLE `users` MODIFY COLUMN `status` enum('registered','active','blocked','deleted') NOT NULL;
