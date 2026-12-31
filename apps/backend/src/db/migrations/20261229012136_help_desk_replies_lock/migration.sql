-- the row the creates of a saved help desk answer lock, see HelpDeskRepliesRepository.create. Unlike a setting it
-- doesn't depend on the seed, so a fresh database gets it here too.
INSERT IGNORE INTO `locks` (`name`) VALUES ('helpDeskReplies');
