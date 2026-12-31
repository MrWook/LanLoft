import {
  mysqlTable,
  varchar,
  int,
  index,
  text,
  bigint,
  char,
} from 'drizzle-orm/mysql-core'
import { createInsertSchema, createSelectSchema } from 'drizzle-orm/typebox'
import { relations } from 'drizzle-orm/_relations'
import filesTable from './files'

export const downloadsTable = mysqlTable(
  'downloads',
  {
    id: int('id').autoincrement().primaryKey(),
    name: varchar('name', { length: 191 }).notNull().unique(),
    description: text('description'),
    // null for a download that is a link
    fileId: int('fileId').references(() => filesTable.id, {
      onDelete: 'restrict',
      onUpdate: 'restrict',
    }),
    url: varchar('url', { length: 2048 }),
    // in bytes, 8 GiB uploads exceed the int range
    size: bigint('size', { mode: 'number' }),
    // SHA-256 as lowercase hex
    checksum: char('checksum', { length: 64 }),
    // A file the download agent keeps in its folder without an upload: the name it lists as a loose file and its size in
    // bytes. A download is of kind agent when this is set and neither fileId nor url is.
    agentFileName: varchar('agentFileName', { length: 255 }),
    agentFileSize: bigint('agentFileSize', { mode: 'number' }),
    imageId: int('imageId')
      .notNull()
      .references(() => filesTable.id, {
        onDelete: 'restrict',
        onUpdate: 'restrict',
      }),
    // how often the file or link was fetched since the party began, reset by the archive
    fetchCount: int('fetchCount').notNull().default(0),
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
    fields: [downloadsTable.imageId],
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
