ALTER TABLE `downloads` MODIFY COLUMN `fileId` int;--> statement-breakpoint
ALTER TABLE `downloads` ADD `url` varchar(2048);--> statement-breakpoint
ALTER TABLE `downloads` ADD `size` bigint;--> statement-breakpoint
ALTER TABLE `downloads` ADD `checksum` char(64);