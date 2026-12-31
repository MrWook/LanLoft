-- The column starts empty, takes the creation time of every existing tournament and only then refuses a null, since
-- a tournament stored before it has no other last change to show.
ALTER TABLE `tournaments` ADD `updatedAt` datetime(3);
--> statement-breakpoint
UPDATE `tournaments` SET `updatedAt` = `createdAt`;
--> statement-breakpoint
ALTER TABLE `tournaments` MODIFY `updatedAt` datetime(3) NOT NULL;
--> statement-breakpoint
-- the settings route only updates the settings that exist, so a database seeded before the tournaments in the
-- timetable gets the switch here. A fresh database has no settings yet, as the migrations run before the seed,
-- which adds it there: this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'timetableShowTournaments', 'true' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
