ALTER TABLE `gameServerInfo` DROP CONSTRAINT `gameServerInfo_serverId_gameServers_id_fk`;--> statement-breakpoint
DROP INDEX `gameServerInfo_serverId_gameServers_id_fk` ON `gameServerInfo`--> statement-breakpoint
ALTER TABLE `gameServerInfo` ADD PRIMARY KEY (`serverId`);--> statement-breakpoint
CREATE INDEX `gamedigId` ON `games` (`gamedigId`);--> statement-breakpoint
CREATE INDEX `etiId` ON `games` (`etiId`);--> statement-breakpoint
CREATE UNIQUE INDEX `uniqueNameLanguage` ON `markupContent` (`name`,`language`);--> statement-breakpoint
ALTER TABLE `gameServerInfo` ADD CONSTRAINT `gameServerInfo_serverId_gameServers_id_fkey` FOREIGN KEY (`serverId`) REFERENCES `gameServers`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;