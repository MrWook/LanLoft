import type { MySql2Database } from 'drizzle-orm/mysql2'
import SettingsRepository from '../../db/repository/Settings'
import MenuRepository from '../../db/repository/Menu'
import { ALWAYS_ACTIVE_MENU_KEYS } from '@repo/shared/src/api/admin/settings/editSettings.schema'

// Saves the settings and switches the menu entries in one transaction, so a failure leaves the settings page as it was
// instead of half of the change. Every menu entry not in activeMenuIds is switched off, except the settings page and
// its section, which no save switches off.
const saveSettings = async (
  db: MySql2Database,
  settings: Record<string, string>,
  activeMenuIds: number[],
): Promise<void> => {
  await db.transaction(async (tx) => {
    const settingsRepository = new SettingsRepository(tx)
    const menuRepository = new MenuRepository(tx)

    for (const [name, value] of Object.entries(settings)) {
      await settingsRepository.update(name, value)
    }
    for (const entry of await menuRepository.findAll()) {
      if (
        activeMenuIds.includes(entry.id) ||
        ALWAYS_ACTIVE_MENU_KEYS.includes(entry.titleKey)
      ) {
        await menuRepository.activateEntry(entry.id)
      } else {
        await menuRepository.deactivateEntry(entry.id)
      }
    }
  })
}

export default saveSettings
