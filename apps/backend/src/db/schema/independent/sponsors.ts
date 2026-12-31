import { int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import filesTable from './files'

// The sponsors outlive the parties: the orga enters them once, so the table is not wiped with the party.
export const sponsorsTable = mysqlTable('sponsors', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 100 }).notNull(),
  // a sponsor without a logo is shown by its name
  logoId: int('logoId').references(() => filesTable.id, {
    onDelete: 'set null',
    onUpdate: 'restrict',
  }),
  link: varchar('link', { length: 500 }),
  position: int('position').notNull(),
})

export default sponsorsTable

export type SponsorsTable = typeof sponsorsTable.$inferSelect // return type when queried
export type SponsorsTableNew = typeof sponsorsTable.$inferInsert // insert type

// Schema for inserting a sponsor - can be used to validate API requests
export const insertSponsorsSchema = createInsertSchema(sponsorsTable)
// Schema for selecting a sponsor - can be used to validate API responses
export const selectSponsorsSchemaEntry = createSelectSchema(sponsorsTable)
