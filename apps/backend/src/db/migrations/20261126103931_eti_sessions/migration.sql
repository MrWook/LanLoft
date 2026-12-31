CREATE TABLE `etiGameSessions` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`playerId` int NOT NULL,
	`etiGameId` varchar(191) NOT NULL,
	`startedAt` datetime(3) NOT NULL,
	`endedAt` datetime(3),
	`durationSeconds` int,
	`lanServerSessionId` int,
	CONSTRAINT `etiGameSessionsLanServerSession` UNIQUE INDEX(`lanServerSessionId`)
);
--> statement-breakpoint
CREATE TABLE `etiPlayers` (
	`id` int AUTO_INCREMENT PRIMARY KEY,
	`source` enum('eti','lanServer') NOT NULL,
	`sourceKey` varchar(191) NOT NULL,
	`name` varchar(191) NOT NULL,
	`ip` varchar(45) NOT NULL,
	`hostname` varchar(191),
	`macAddress` varchar(191),
	`cpu` varchar(191),
	`gpu` varchar(191),
	`mainboard` varchar(191),
	`osEdition` varchar(191),
	`systemProductName` varchar(191),
	`biosRelease` varchar(191),
	`ramGb` int,
	`firstSeenAt` datetime NOT NULL,
	`lastSeenAt` datetime NOT NULL,
	CONSTRAINT `etiPlayersSource` UNIQUE INDEX(`source`,`sourceKey`)
);
--> statement-breakpoint
CREATE INDEX `etiGameSessionsPlayerOpen` ON `etiGameSessions` (`playerId`,`endedAt`);--> statement-breakpoint
ALTER TABLE `etiGameSessions` ADD CONSTRAINT `etiGameSessions_playerId_etiPlayers_id_fkey` FOREIGN KEY (`playerId`) REFERENCES `etiPlayers`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;