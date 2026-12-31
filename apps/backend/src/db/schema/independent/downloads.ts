import { mysqlTable, varchar, int, index, text } from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import filesTable from './files'

export const downloadsTable = mysqlTable(
  'downloads',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull().unique(),
    description: text('description'),
    fileId: int('fileId')
      .notNull()
      .references(() => filesTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
    imageId: int('imageId')
      .notNull()
      .references(() => filesTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
  },
  (table) => [
    index('fileId').on(table.fileId),
    index('imageId').on(table.imageId),
  ],
)

export const downloadsRelations = relations(downloadsTable, ({ one }) => ({
  fileId: one(filesTable, {
    fields: [downloadsTable.fileId],
    references: [filesTable.id],
  }),
  imageId: one(filesTable, {
    fields: [downloadsTable.fileId],
    references: [filesTable.id],
  }),
}))

// export const downloadsRelations = defineRelations(
//   { downloads: downloadsTable, files: filesTable },
//   (relations) => ({
//     downloads: {
//       fileId: relations.one.files({
//         from: relations.downloads.fileId,
//         to: relations.files.id,
//       }),
//       imageId: relations.one.files({
//         from: relations.downloads.imageId,
//         to: relations.files.id,
//       }),
//     },
//   }),
// )

export default downloadsTable

export type DownloadsTable = typeof downloadsTable.$inferSelect // return type when queried
export type DownloadsTableNew = typeof downloadsTable.$inferInsert // insert type

// Schema for inserting a user - can be used to validate API requests
export const insertDownloadsSchema = createInsertSchema(downloadsTable)
// Schema for selecting a user - can be used to validate API responses
export const selectDownloadsSchemaEntry = createSelectSchema(downloadsTable)
