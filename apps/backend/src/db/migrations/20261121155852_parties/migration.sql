CREATE TABLE `parties` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`name` varchar(255) NOT NULL,
	`start` datetime NOT NULL,
	`end` datetime NOT NULL,
	`recap` json NOT NULL,
	`createdAt` datetime NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
