CREATE TABLE `helpDeskReplies` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`language` varchar(4) NOT NULL,
	`title` varchar(64) NOT NULL,
	`text` varchar(1000) NOT NULL,
	`position` int NOT NULL
);
--> statement-breakpoint
ALTER TABLE `helpDeskTickets` ADD `answer` varchar(1000);--> statement-breakpoint
CREATE INDEX `helpDeskReplies_language_idx` ON `helpDeskReplies` (`language`);--> statement-breakpoint
INSERT INTO `helpDeskReplies` (`language`, `title`, `text`, `position`) VALUES
	('de', 'PC neu starten', 'Starte deinen PC bitte einmal neu. Wenn das Problem danach noch besteht, melde dich noch einmal.', 0),
	('de', 'WLAN-Passwort', 'Das WLAN-Passwort hängt am Eingang aus.', 1),
	('de', 'Fundsachen', 'Gefundene Sachen liegen am Tresen. Schau dort einmal nach.', 2),
	('en', 'Restart the PC', 'Please restart your PC. If the problem is still there afterwards, get in touch again.', 0),
	('en', 'Wi-Fi password', 'The Wi-Fi password is posted at the entrance.', 1),
	('en', 'Lost and found', 'Found items are at the counter. Have a look there.', 2);
--> statement-breakpoint
INSERT IGNORE INTO `permissions` (`name`, `permissionGroupId`) SELECT 'helpDeskRepliesManage', `id` FROM `permissionGroups` WHERE `name` IN ('orga', 'admin');
