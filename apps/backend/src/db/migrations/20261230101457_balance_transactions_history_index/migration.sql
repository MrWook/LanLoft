-- The new index comes first: the foreign key on userId needs an index starting with it, so MariaDB refuses to drop the old one before.
CREATE INDEX `balanceTransactions_userId_createdAt_id_idx` ON `balanceTransactions` (`userId`,`createdAt`,`id`);--> statement-breakpoint
DROP INDEX `balanceTransactions_userId_idx` ON `balanceTransactions`;
