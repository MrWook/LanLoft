import { mysqlTable, int, mysqlEnum, primaryKey } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { DiscountTargetKind } from '@repo/shared/src/api/admin/orders/discounts.schema'
import discountsTable from './discounts'

// What a discount applies to. The target id names an item, a bundle or an item tag by its kind, so it has no foreign
// key: a target whose item or bundle is deleted matches nothing any more, and the discount's dialog leaves it out, so
// it goes when the discount is saved again.
export const discountTargetsTable = mysqlTable(
  'discountTargets',
  {
    discountId: int('discountId')
      .notNull()
      .references(() => discountsTable.id, {
        onDelete: 'cascade',
        onUpdate: 'cascade',
      }),
    kind: mysqlEnum('kind', DiscountTargetKind).notNull(),
    targetId: int('targetId').notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.discountId, table.kind, table.targetId] }),
  ],
)

export const discountTargetsRelations = relations(
  discountTargetsTable,
  ({ one }) => ({
    discount: one(discountsTable, {
      fields: [discountTargetsTable.discountId],
      references: [discountsTable.id],
    }),
  }),
)

export default discountTargetsTable

export type DiscountTargetsTable = typeof discountTargetsTable.$inferSelect // return type when queried
export type DiscountTargetsTableNew = typeof discountTargetsTable.$inferInsert // insert type

export const insertDiscountTargetsSchema =
  createInsertSchema(discountTargetsTable)
export const selectDiscountTargetsSchemaEntry =
  createSelectSchema(discountTargetsTable)
