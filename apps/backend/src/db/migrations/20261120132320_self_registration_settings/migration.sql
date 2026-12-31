-- the settings route only updates the settings that exist, so a database seeded before the sign-up settings gets them
-- here. A fresh database has no settings yet, as the migrations run before the seed, which adds them there: the seed runs
-- only while the settings are empty, so this must not insert into an empty table.
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'selfRegistration', 'false' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
--> statement-breakpoint
INSERT IGNORE INTO `settings` (`name`, `value`) SELECT 'selfRegistrationApproval', 'true' FROM DUAL WHERE EXISTS (SELECT 1 FROM `settings`);
