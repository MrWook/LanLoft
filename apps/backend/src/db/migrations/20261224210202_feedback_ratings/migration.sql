ALTER TABLE `feedback` MODIFY COLUMN `feedback` mediumtext;--> statement-breakpoint
ALTER TABLE `feedback` ADD `ratingFood` tinyint;--> statement-breakpoint
ALTER TABLE `feedback` ADD `ratingNetwork` tinyint;--> statement-breakpoint
ALTER TABLE `feedback` ADD `ratingOrganisation` tinyint;--> statement-breakpoint
ALTER TABLE `feedback` ADD `ratingOverall` tinyint;