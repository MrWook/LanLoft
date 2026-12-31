CREATE TABLE `screenPanels` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`title` varchar(64) NOT NULL,
	`markup` text,
	`imageFileId` int,
	`showFrom` datetime,
	`showUntil` datetime,
	`createdAt` datetime NOT NULL
);
--> statement-breakpoint
ALTER TABLE `screenPanels` ADD CONSTRAINT `screenPanels_imageFileId_files_id_fkey` FOREIGN KEY (`imageFileId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;