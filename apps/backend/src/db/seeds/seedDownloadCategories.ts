import { MySql2Database } from 'drizzle-orm/mysql2'
import downloadCategoriesTable from '../schema/independent/downloadCategories'
import SettingsRepository from '../repository/Settings'

const GERMAN_NAMES = ['Spiel', 'Patch', 'Tool', 'Karte', 'Sonstiges'] as const
const ENGLISH_NAMES = ['Game', 'Patch', 'Tool', 'Map', 'Other'] as const

// The names are stored once and shown as they are, so they follow the language of the party at the time of the seed;
// the staff rename them afterwards. The seed runs after the settings, so the language is there.
export default async function seedDownloadCategories(
  db: MySql2Database,
): Promise<void> {
  const language = await new SettingsRepository(db).findValue('language')
  const names = language === 'de' ? GERMAN_NAMES : ENGLISH_NAMES
  await db
    .insert(downloadCategoriesTable)
    .values(names.map((name, position) => ({ name, position })))
    .execute()
}
