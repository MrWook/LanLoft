import { int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import { DOWNLOAD_CATEGORY_NAME_MAX_LENGTH } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'

// The groups the downloads page sorts its downloads into, in the order of `position`. The names are stored once and
// shown as they are, so the staff rename them freely. They belong to the installation, not to a party, so the archive's
// wipe leaves them alone; a download whose category is deleted keeps no category.
export const downloadCategoriesTable = mysqlTable('downloadCategories', {
  id: int('id').autoincrement().primaryKey(),
  name: varchar('name', {
    length: DOWNLOAD_CATEGORY_NAME_MAX_LENGTH,
  }).notNull(),
  position: int('position').notNull(),
})

export default downloadCategoriesTable

export type DownloadCategoriesTable =
  typeof downloadCategoriesTable.$inferSelect
export type DownloadCategoriesTableNew =
  typeof downloadCategoriesTable.$inferInsert
