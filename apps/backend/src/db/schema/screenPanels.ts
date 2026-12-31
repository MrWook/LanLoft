import {
  datetime,
  int,
  mysqlTable,
  text,
  varchar,
} from 'drizzle-orm/mysql-core'
import { SCREEN_PANEL_TITLE_MAX_LENGTH } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import filesTable from './independent/files'

// The panels the orga adds to the big screen. They belong to one party, so the archive deletes them with their images
// and drops their `custom:<id>` entries from the screenPanels setting.
export const screenPanelsTable = mysqlTable('screenPanels', {
  id: int('id').autoincrement().primaryKey(),
  title: varchar('title', { length: SCREEN_PANEL_TITLE_MAX_LENGTH }).notNull(),
  // Markdown, null for a panel that shows its image only
  markup: text('markup'),
  // A file deleted on the files page leaves the panel without its image instead of being refused
  imageFileId: int('imageFileId').references(() => filesTable.id, {
    onDelete: 'set null',
    onUpdate: 'restrict',
  }),
  // the window the screen shows the panel in, null leaves that side open
  showFrom: datetime('showFrom', { mode: 'date' }),
  showUntil: datetime('showUntil', { mode: 'date' }),
  createdAt: datetime('createdAt', { mode: 'date' }).notNull(),
})

export default screenPanelsTable

export type ScreenPanelsTable = typeof screenPanelsTable.$inferSelect // return type when queried
export type ScreenPanelsTableNew = typeof screenPanelsTable.$inferInsert // insert type
