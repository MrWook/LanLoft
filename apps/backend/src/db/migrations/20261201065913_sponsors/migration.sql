CREATE TABLE `sponsors` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(100) NOT NULL,
	`logoId` int,
	`link` varchar(500),
	`position` int NOT NULL
);
--> statement-breakpoint
ALTER TABLE `sponsors` ADD CONSTRAINT `sponsors_logoId_files_id_fkey` FOREIGN KEY (`logoId`) REFERENCES `files`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;