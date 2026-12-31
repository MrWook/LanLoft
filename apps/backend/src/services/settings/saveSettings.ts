import type { MySql2Database } from 'drizzle-orm/mysql2'
import SettingsRepository from '../../db/repository/Settings'
import MenuRepository from '../../db/repository/Menu'
import ScreenPanelsRepository from '../../db/repository/ScreenPanels'
import { ALWAYS_ACTIVE_MENU_KEYS } from '@repo/shared/src/api/admin/settings/editSettings.schema'
import {
  customPanelId,
  isCustomPanel,
} from '@repo/shared/src/api/admin/settings/settingsTypes'

export type SaveSettingsResult = 'saved' | 'screenPanelUnknown'

// A panel deleted in another tab must not stay named in the setting, where the screen would wait for it. The id is read
// as a number, so custom:007 names panel 7, and 0 names no panel. The check runs under the lock of the setting's row,
// which the delete of a panel takes too before it drops its entry: a delete that committed before is seen here, and one
// that comes after waits and drops the entry from the list saved here. The panels are read without a lock, as the
// delete holds its panel's row while it waits for the setting's, and the snapshot of this read starts after the lock.
const areScreenPanelsKnown = async (
  tx: MySql2Database,
  screenPanels: string,
): Promise<boolean> => {
  const customIds = screenPanels
    .split(',')
    .filter(isCustomPanel)
    .map(customPanelId)
  if (!customIds.length) {
    return true
  }
  await new SettingsRepository(tx).lock('screenPanels')
  const existing = await new ScreenPanelsRepository(tx).existingIds(customIds)
  return customIds.every((id) => existing.includes(id))
}

// Thrown inside the transaction, so a refused list rolls back the settings written before it
class ScreenPanelUnknownError extends Error {}

// Saves the settings and switches the menu entries in one transaction, so a failure leaves the settings page as it was
// instead of half of the change. Every menu entry not in activeMenuIds is switched off, except the settings page and
// its section, which no save switches off. Saves nothing and answers screenPanelUnknown when the screenPanels sent name
// a panel that doesn't exist.
const saveSettings = async (
  db: MySql2Database,
  settings: Readonly<Record<string, string>>,
  activeMenuIds: readonly number[],
): Promise<SaveSettingsResult> => {
  try {
    await db.transaction(async (tx) => {
      const settingsRepository = new SettingsRepository(tx)
      const menuRepository = new MenuRepository(tx)

      // The archive of a party locks name first and then screenPanels, lanPartyStart and lanPartyEnd, while the body
      // names its settings in any order. Taking name first, before any other setting row, makes a save wait for a
      // running archive while it holds nothing the archive needs, so the two can't deadlock whatever the order of
      // the body, and two saves run one after the other too.
      await settingsRepository.lock('name')
      for (const [name, value] of Object.entries(settings)) {
        if (name === 'screenPanels') {
          const isKnown = await areScreenPanelsKnown(tx, value)
          if (!isKnown) {
            throw new ScreenPanelUnknownError()
          }
        }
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
  } catch (error) {
    if (error instanceof ScreenPanelUnknownError) {
      return 'screenPanelUnknown'
    }
    throw error
  }
  return 'saved'
}

export default saveSettings
