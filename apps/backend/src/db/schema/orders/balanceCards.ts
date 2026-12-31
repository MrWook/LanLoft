import {
  mysqlTable,
  int,
  varchar,
  datetime,
  uniqueIndex,
} from 'drizzle-orm/mysql-core'
import { CARD_UID_MAX_LENGTH } from '@repo/shared/src/api/general/orders/orderTypes'
import usersTable from '../users'

// The NFC card of a user, by its normalized uid (see normalizeCardUid). The two keys hold a card to one user and a user
// to one card, even when two requests race: the second insert fails on the key.
export const balanceCardsTable = mysqlTable(
  'balanceCards',
  {
    uid: varchar('uid', { length: CARD_UID_MAX_LENGTH }).primaryKey(),
    userId: int('userId')
      .notNull()
      .references(() => usersTable.id, {
        onDelete: 'cascade',
        onUpdate: 'restrict',
      }),
    linkedAt: datetime('linkedAt', { mode: 'date' }).notNull(),
  },
  (table) => [uniqueIndex('balanceCards_userId_unique').on(table.userId)],
)

export default balanceCardsTable

export type BalanceCardsTable = typeof balanceCardsTable.$inferSelect // return type when queried
export type BalanceCardsTableNew = typeof balanceCardsTable.$inferInsert // insert type
