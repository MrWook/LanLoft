import { mysqlTable, text, varchar } from 'drizzle-orm/mysql-core'

// Values the server keeps for itself, e.g. the generated VAPID keys. No route returns them and a party wipe keeps them.
export const serverSecretsTable = mysqlTable('serverSecrets', {
  name: varchar('name', { length: 64 }).notNull().primaryKey(),
  value: text('value').notNull(),
})

export default serverSecretsTable

export type ServerSecretsTable = typeof serverSecretsTable.$inferSelect
