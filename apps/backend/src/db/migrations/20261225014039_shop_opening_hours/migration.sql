-- INSERT IGNORE: a setting that exists stays. A fresh database has no settings yet when this runs, so the select finds
-- none and the seed writes them
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'shopClosed', 'false' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'shopClosedReason', '' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'shopReopensAt', '' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'shopOpeningHours', '' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'shopOpenNotifiedAt', '' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
