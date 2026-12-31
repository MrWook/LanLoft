ALTER TABLE `sponsors` DROP CONSTRAINT `sponsors_logoId_files_id_fkey`;--> statement-breakpoint
ALTER TABLE `feedback` ADD `userId` int;--> statement-breakpoint
ALTER TABLE `feedback` ADD CONSTRAINT `feedback_userId_users_id_fkey` FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE RESTRICT;--> statement-breakpoint
ALTER TABLE `sponsors` ADD CONSTRAINT `sponsors_logoId_files_id_fkey` FOREIGN KEY (`logoId`) REFERENCES `files`(`id`) ON DELETE RESTRICT ON UPDATE RESTRICT;