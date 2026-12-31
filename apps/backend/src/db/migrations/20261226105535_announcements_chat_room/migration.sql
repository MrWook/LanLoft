-- the settings route only updates the settings that exist, so a database seeded before the announcement room gets the
-- setting here. A fresh database has no settings yet, as the migrations run before the seed, which adds it there: this
-- must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'announcementsChatRoomId', '' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
