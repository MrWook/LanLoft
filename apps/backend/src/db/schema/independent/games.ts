import { mysqlTable, varchar, index, int } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'

export const gamesTable = mysqlTable(
  'games',
  {
    // The name stays the key every other table points at; the id lets an announcement target name a game by number.
    id: int('id').autoincrement().notNull().unique(),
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

// The game as the API and the lists know it, by its name; the id only serves announcement targets.
export type GamesTable = Omit<typeof gamesTable.$inferSelect, 'id'>
export type GamesTableNew = typeof gamesTable.$inferInsert

export const insertGamesSchema = createInsertSchema(gamesTable)
export const selectGamesSchemaEntry = createSelectSchema(gamesTable)
