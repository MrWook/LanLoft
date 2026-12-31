import { mysqlTable, varchar, index } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const gamesTable = mysqlTable(
  'games',
  {
    name: varchar('name', { length: 191 }).notNull().primaryKey(),
    gamedigId: varchar('gamedigId', { length: 191 }),
    etiId: varchar('etiId', { length: 191 }),
  },
  // join keys of the playing list and the game server list
  (table) => [
    index('gamedigId').on(table.gamedigId),
    index('etiId').on(table.etiId),
  ],
)

export default gamesTable

export type GamesTable = typeof gamesTable.$inferSelect
export type GamesTableNew = typeof gamesTable.$inferInsert

export const insertGamesSchema = createInsertSchema(gamesTable)
export const selectGamesSchemaEntry = createSelectSchema(gamesTable)
