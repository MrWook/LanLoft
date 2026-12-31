CREATE TABLE `gameServerStatusEvents` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`gameServerId` int NOT NULL,
	`online` boolean NOT NULL,
	`at` datetime NOT NULL,
	-- drizzle-kit generates inline foreign keys without their actions, which the snapshot holds
	CONSTRAINT `gameServerStatusEvents_gameServerId_gameServers_id_fkey` FOREIGN KEY (`gameServerId`) REFERENCES `gameServers`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT
);
--> statement-breakpoint
CREATE INDEX `gameServerStatusEvents_gameServerId_at_idx` ON `gameServerStatusEvents` (`gameServerId`,`at`);