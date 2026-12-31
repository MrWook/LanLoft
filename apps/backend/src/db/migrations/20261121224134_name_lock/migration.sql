CREATE TABLE `locks` (
	`name` varchar(64) PRIMARY KEY
);
--> statement-breakpoint
CREATE INDEX `nickname` ON `users` (`nickname`);
--> statement-breakpoint
-- the row the claims of a username or nickname lock, see UsersRepository.withNameLock. Unlike a setting it doesn't
-- depend on the seed, so a fresh database gets it here too.
INSERT INTO `locks` (`name`) VALUES ('userNames');
