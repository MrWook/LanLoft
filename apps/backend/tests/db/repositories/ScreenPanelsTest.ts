import { eq } from 'drizzle-orm'
import ScreenPanelsRepository from '../../../src/db/repository/ScreenPanels'
import screenPanelsTable, {
  ScreenPanelsTable,
} from '../../../src/db/schema/screenPanels'

class ScreenPanelsTestRepository extends ScreenPanelsRepository {
  async seedEntry(overwriteEntry?: Partial<ScreenPanelsTable>) {
    const values = {
      title: 'Wi-Fi',
      markup: 'SSID LanLoft',
      imageFileId: null,
      showFrom: null,
      showUntil: null,
      createdAt: new Date('2026-12-23T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(screenPanelsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async findRow(id: number): Promise<ScreenPanelsTable | undefined> {
    const rows = await this.db
      .select()
      .from(screenPanelsTable)
      .where(eq(screenPanelsTable.id, id))
      .execute()
    return rows.at(0)
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(screenPanelsTable).execute()
  }
}

export default ScreenPanelsTestRepository
