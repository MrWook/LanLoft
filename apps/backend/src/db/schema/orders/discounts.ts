import {
  mysqlTable,
  int,
  varchar,
  boolean,
  datetime,
  mysqlEnum,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import { DiscountKind } from '@repo/shared/src/api/admin/orders/discounts.schema'
import discountTargetsTable from './discountTargets'

// A price cut of the shop for a time: a percentage off the list price or a fixed price, between startsAt and endsAt and,
// with a daily window, only between dailyFrom and dailyUntil (wall-clock "HH:MM" in the party's zone) on each day.
export const discountsTable = mysqlTable('discounts', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', { length: 191 }).notNull(),
  kind: mysqlEnum('kind', DiscountKind).notNull(),
  // a percentage for `percent`, cents for `fixedPrice`
  value: int('value').notNull(),
  startsAt: datetime('startsAt', { mode: 'date' }).notNull(),
  endsAt: datetime('endsAt', { mode: 'date' }).notNull(),
  dailyFrom: varchar('dailyFrom', { length: 5 }),
  dailyUntil: varchar('dailyUntil', { length: 5 }),
  isActive: boolean('isActive').notNull().default(true),
})

export const discountsRelations = relations(discountsTable, ({ many }) => ({
  targets: many(discountTargetsTable),
}))

export default discountsTable

export type DiscountsTable = typeof discountsTable.$inferSelect // return type when queried
export type DiscountsTableNew = typeof discountsTable.$inferInsert // insert type

export const insertDiscountsSchema = createInsertSchema(discountsTable)
export const selectDiscountsSchemaEntry = createSelectSchema(discountsTable)
