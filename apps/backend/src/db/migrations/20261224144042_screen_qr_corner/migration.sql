-- the settings route only updates the settings that exist, so a database seeded before the QR code of the big screen gets
-- it here. A fresh database has no settings yet, as the migrations run before the seed, which adds it there: the seed
-- runs only while the settings are empty, so this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'screenQrCorner', 'false' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
