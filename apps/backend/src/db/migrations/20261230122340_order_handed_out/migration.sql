ALTER TABLE `orders` ADD `handedOutAt` datetime;--> statement-breakpoint
-- An order that is done was handed out when it got that status.
UPDATE `orders` SET `handedOutAt` = `statusChangedAt` WHERE `status` = 'done';
