import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, inArray, isNotNull, type SQL } from 'drizzle-orm'
import type { EditScreenPanelBody } from '@repo/shared/src/api/admin/screen/editScreenPanel.schema'
import type { ScreenPanelItem } from '@repo/shared/src/api/general/screen/screenPanels.schema'
import {
  customPanelId,
  isCustomPanel,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import filesTable from '../schema/independent/files'
import screenPanelsTable from '../schema/screenPanels'
import SettingsRepository from './Settings'

const SETTING = 'screenPanels'

// The file a panel's image is stored in
export interface ScreenPanelImage {
  id: number
  filePath: string
}

// What a panel's image is at that moment: null for a panel without one
export interface ScreenPanelImageHolder {
  image: ScreenPanelImage | null
}

const toDate = (value: string | null): Date | null =>
  value === null ? null : new Date(value)

const toIso = (value: Date | null): string | null =>
  value === null ? null : value.toISOString()

class ScreenPanelsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // in the order they were created, which the setting's order overrides on the screen
  async list(): Promise<ScreenPanelItem[]> {
    return await this.selectPanels(this.db)
  }

  async existingIds(ids: readonly number[]): Promise<number[]> {
    if (!ids.length) {
      return []
    }
    const rows = await this.db
      .select({ id: screenPanelsTable.id })
      .from(screenPanelsTable)
      .where(inArray(screenPanelsTable.id, [...ids]))
      .execute()
    return rows.map(({ id }) => id)
  }

  // Answers with the row as stored, read back in the same transaction: the column keeps whole seconds in UTC, so a
  // time sent with milliseconds or an offset comes back as the list shows it.
  async create({
    title,
    markup,
    showFrom,
    showUntil,
  }: EditScreenPanelBody): Promise<ScreenPanelItem> {
    return await this.db.transaction(async (transaction) => {
      const [{ id }] = await transaction
        .insert(screenPanelsTable)
        .values({
          title,
          markup,
          showFrom: toDate(showFrom),
          showUntil: toDate(showUntil),
          createdAt: new Date(),
        })
        .$returningId()
      const [panel] = await this.selectPanels(
        transaction,
        eq(screenPanelsTable.id, id),
      )
      return panel
    })
  }

  // false when the panel doesn't exist
  async update(
    id: number,
    { title, markup, showFrom, showUntil }: EditScreenPanelBody,
  ): Promise<boolean> {
    await this.db
      .update(screenPanelsTable)
      .set({
        title,
        markup,
        showFrom: toDate(showFrom),
        showUntil: toDate(showUntil),
      })
      .where(eq(screenPanelsTable.id, id))
      .execute()
    // an update to the values the row has reports no change, so the row decides, not the update
    const rows = await this.db
      .select({ id: screenPanelsTable.id })
      .from(screenPanelsTable)
      .where(eq(screenPanelsTable.id, id))
      .execute()
    return rows.length > 0
  }

  // The panel's text, to look for the images an edit or the removal drops; null when the panel doesn't exist
  async findMarkup(id: number): Promise<{ markup: string | null } | null> {
    const rows = await this.db
      .select({ markup: screenPanelsTable.markup })
      .from(screenPanelsTable)
      .where(eq(screenPanelsTable.id, id))
      .execute()
    return rows.at(0) ?? null
  }

  // null when the panel doesn't exist
  async findImage(id: number): Promise<ScreenPanelImageHolder | null> {
    return await this.readImage(this.db, id, false)
  }

  // Gives the panel the image (or none with null) and returns the one it replaced, so a change at the same moment
  // can't leave a file behind; null when the panel doesn't exist.
  async setImage(
    id: number,
    fileId: number | null,
  ): Promise<ScreenPanelImageHolder | null> {
    return await this.db.transaction(async (transaction) => {
      const holder = await this.readImage(transaction, id, true)
      if (!holder) {
        return null
      }
      await transaction
        .update(screenPanelsTable)
        .set({ imageFileId: fileId })
        .where(eq(screenPanelsTable.id, id))
        .execute()
      return holder
    })
  }

  // The image the removed panel had, to delete its file; null when the panel doesn't exist. The setting loses the
  // panel's entry in the same transaction, so the big screen never names a panel that is gone.
  async remove(id: number): Promise<ScreenPanelImageHolder | null> {
    return await this.db.transaction(async (transaction) => {
      const holder = await this.readImage(transaction, id, true)
      if (!holder) {
        return null
      }
      await transaction
        .delete(screenPanelsTable)
        .where(eq(screenPanelsTable.id, id))
        .execute()
      await this.dropFromSetting(
        transaction,
        (entry) => isCustomPanel(entry) && customPanelId(entry) === id,
      )
      return holder
    })
  }

  // Deletes every panel with its image's file row and drops all custom entries from the setting, for the wipe of a
  // party; runs on the caller's transaction and returns the paths of the images to delete once it committed.
  async removeAll(): Promise<string[]> {
    const images = await this.db
      .select({ id: filesTable.id, filePath: filesTable.filePath })
      .from(screenPanelsTable)
      .innerJoin(filesTable, eq(filesTable.id, screenPanelsTable.imageFileId))
      .where(isNotNull(screenPanelsTable.imageFileId))
      // A locking read sees the panels committed after the archive's snapshot too, so no image row is left behind
      .for('update')
      .execute()
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(screenPanelsTable).execute()
    if (images.length) {
      await this.db
        .delete(filesTable)
        .where(
          inArray(
            filesTable.id,
            images.map(({ id }) => id),
          ),
        )
        .execute()
    }
    await this.dropFromSetting(this.db, isCustomPanel)
    return images.map(({ filePath }) => filePath)
  }

  // An empty result stays empty, the screen falls back to its default panels for it
  private async dropFromSetting(
    db: MySql2Database,
    isDropped: (entry: string) => boolean,
  ): Promise<void> {
    const settings = new SettingsRepository(db)
    const value = await settings.lockValue(SETTING)
    if (value === null) {
      return
    }
    const kept = value
      .split(',')
      .filter((entry) => !isDropped(entry))
      .join(',')
    if (kept !== value) {
      await settings.update(SETTING, kept)
    }
  }

  private async selectPanels(
    db: Pick<MySql2Database, 'select'>,
    where?: SQL,
  ): Promise<ScreenPanelItem[]> {
    const rows = await db
      .select({
        id: screenPanelsTable.id,
        title: screenPanelsTable.title,
        markup: screenPanelsTable.markup,
        imageUrl: filesTable.filePath,
        showFrom: screenPanelsTable.showFrom,
        showUntil: screenPanelsTable.showUntil,
      })
      .from(screenPanelsTable)
      .leftJoin(filesTable, eq(filesTable.id, screenPanelsTable.imageFileId))
      .where(where)
      .orderBy(asc(screenPanelsTable.id))
      .execute()
    return rows.map((row) => ({
      ...row,
      showFrom: toIso(row.showFrom),
      showUntil: toIso(row.showUntil),
    }))
  }

  private async readImage(
    db: Pick<MySql2Database, 'select'>,
    id: number,
    isLocked: boolean,
  ): Promise<ScreenPanelImageHolder | null> {
    const query = db
      .select({ fileId: filesTable.id, filePath: filesTable.filePath })
      .from(screenPanelsTable)
      .leftJoin(filesTable, eq(filesTable.id, screenPanelsTable.imageFileId))
      .where(eq(screenPanelsTable.id, id))
    const rows = await (isLocked ? query.for('update') : query).execute()
    if (!rows.length) {
      return null
    }
    const [{ fileId, filePath }] = rows
    const hasImage = fileId !== null && filePath !== null
    return { image: hasImage ? { id: fileId, filePath } : null }
  }
}

export default ScreenPanelsRepository
