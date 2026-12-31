ALTER TABLE `announcements` ADD `scheduledAnnouncementId` int;--> statement-breakpoint
ALTER TABLE `scheduledAnnouncements` ADD `repeatEveryHours` int;--> statement-breakpoint
ALTER TABLE `scheduledAnnouncements` ADD `repeatUntil` datetime;--> statement-breakpoint
CREATE INDEX `announcements_scheduledAnnouncementId_idx` ON `announcements` (`scheduledAnnouncementId`);