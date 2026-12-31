import {
  mysqlTable,
  int,
  varchar,
  index,
  foreignKey,
} from 'drizzle-orm/mysql-core'
import { ORDER_NOTE_MAX_LENGTH } from '@repo/shared/src/api/general/orders/orderTypes'
import foodRunMenuItemsTable from './foodRunMenuItems'
import foodRunParticipantsTable from './foodRunParticipants'

// One line of a participant: a dish, how many and a note. Leaving a run removes the lines with the participant, while a
// dish with lines cannot be deleted from the menu.
const foodRunLinesTable = mysqlTable(
  'foodRunLines',
  {
    id: int('id').autoincrement().primaryKey(),
    foodRunId: int('foodRunId').notNull(),
    userId: int('userId').notNull(),
    menuItemId: int('menuItemId')
      .notNull()
      .references(() => foodRunMenuItemsTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
    quantity: int('quantity').notNull(),
    note: varchar('note', { length: ORDER_NOTE_MAX_LENGTH })
      .notNull()
      .default(''),
  },
  (table) => [
    foreignKey({
      name: 'foodRunLines_participant_fk',
      columns: [table.foodRunId, table.userId],
      foreignColumns: [
        foodRunParticipantsTable.foodRunId,
        foodRunParticipantsTable.userId,
      ],
    })
      .onDelete('cascade')
      .onUpdate('restrict'),
    index('foodRunLines_participant_idx').on(table.foodRunId, table.userId),
    index('foodRunLines_menuItemId_idx').on(table.menuItemId),
  ],
)

export default foodRunLinesTable

export type FoodRunLinesTable = typeof foodRunLinesTable.$inferSelect // return type when queried
export type FoodRunLinesTableNew = typeof foodRunLinesTable.$inferInsert // insert type
