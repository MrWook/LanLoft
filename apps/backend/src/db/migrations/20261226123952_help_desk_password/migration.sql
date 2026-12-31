ALTER TABLE `helpDeskTickets` MODIFY COLUMN `userId` int;--> statement-breakpoint
ALTER TABLE `helpDeskTickets` MODIFY COLUMN `category` enum('hardware','network','supplies','other','password') NOT NULL;--> statement-breakpoint
ALTER TABLE `helpDeskTickets` ADD `claimedName` varchar(64);