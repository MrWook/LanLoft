ALTER TABLE `scheduledAnnouncements` ADD `repeatAnchorAt` datetime;--> statement-breakpoint
-- a repeating entry repeats from its time, as one created from now on
UPDATE `scheduledAnnouncements` SET `repeatAnchorAt` = `sendAt` WHERE `repeatEveryHours` IS NOT NULL;
