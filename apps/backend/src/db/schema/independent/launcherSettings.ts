import { int, mysqlTable, varchar } from 'drizzle-orm/mysql-core'
import {
  LAUNCHER_KEY_MAX_LENGTH,
  LAUNCHER_VALUE_MAX_LENGTH,
} from '@repo/shared/src/api/admin/launcherSettings/launcherSettings.schema'

// The lines of the launcher.ini, in the order of `position`. They belong to the installation, not to a party, so the
// table is not wiped with the party.
export const launcherSettingsTable = mysqlTable('launcherSettings', {
  key: varchar('key', { length: LAUNCHER_KEY_MAX_LENGTH }).primaryKey(),
  value: varchar('value', { length: LAUNCHER_VALUE_MAX_LENGTH }).notNull(),
  position: int('position').notNull(),
})

export default launcherSettingsTable

export type LauncherSettingsTable = typeof launcherSettingsTable.$inferSelect
export type LauncherSettingsTableNew = typeof launcherSettingsTable.$inferInsert
