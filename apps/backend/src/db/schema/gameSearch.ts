import {
  mysqlTable,
  varchar,
  int,
  mysqlEnum,
  datetime,
  index,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { GameSearchStatus } from '@repo/shared/src/api/gaming/gameSearch/gameSearchTypes'
import gamesTable from './independent/games'
import usersTable from './users'
import gameSearchUsersTable from './gameSearchUsers'

const gameSearchTable = mysqlTable(
  'gameSearch',
  {
    id: int('id').autoincrement().primaryKey(),
    // a game of the catalog, so that a game has one spelling; a merge moves the searches onto the merged game
    gameName: varchar('gameName', { length: 191 })
      .notNull()
      .references(() => gamesTable.name, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    note: varchar('note', { length: 191 }).notNull().default(''),
    // the players in total, the creator included
    maxPlayers: int('maxPlayers').notNull(),
    status: mysqlEnum('status', GameSearchStatus)
      .notNull()
      .default(GameSearchStatus.OPEN),
    // the creator is among the players as well; deleting the creator deletes their searches
    creatorUserId: int('creatorUserId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
    // a stale search closes counted from its last status change
    statusChangedAt: datetime('statusChangedAt', { mode: 'date' }).notNull(),
  },
  (table) => [index('gameSearch_status_idx').on(table.status)],
)

export const gameSearchRelations = relations(
  gameSearchTable,
  ({ one, many }) => ({
    creator: one(usersTable, {
      fields: [gameSearchTable.creatorUserId],
      references: [usersTable.id],
    }),
    players: many(gameSearchUsersTable),
  }),
)

export default gameSearchTable

export type GameSearchTable = typeof gameSearchTable.$inferSelect // return type when queried
export type GameSearchTableNew = typeof gameSearchTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertGameSearchSchema = createInsertSchema(gameSearchTable)
// Schema for selecting a user - can be used to validate API responses
export const selectGameSearchSchemaEntry = createSelectSchema(gameSearchTable)
