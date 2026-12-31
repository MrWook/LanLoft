import { asc, eq, inArray } from 'drizzle-orm'
import DutyShiftsRepository from '../../../src/db/repository/DutyShifts'
import dutyShiftSeriesTable from '../../../src/db/schema/dutyShiftSeries'
import dutyShiftsTable, {
  type DutyShiftsTable,
} from '../../../src/db/schema/dutyShifts'

class DutyShiftsTestRepository extends DutyShiftsRepository {
  async seedEntry(overwriteEntry?: Partial<DutyShiftsTable>) {
    const values = {
      title: 'someShift',
      userId: null,
      start: new Date('2026-11-21T10:00:00.000Z'),
      end: new Date('2026-11-21T12:00:00.000Z'),
      note: null,
      offeredAt: null,
      seriesId: null,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(dutyShiftsTable)
      .values(values)
      .execute()
    return { ...values, id: result[0].insertId }
  }

  // The specs share one table, so each removes only the shifts it made
  async deleteEntries(ids: number[]) {
    if (ids.length === 0) return
    await this.db
      .delete(dutyShiftsTable)
      .where(inArray(dutyShiftsTable.id, ids))
      .execute()
  }

  // The shifts of the series go first, as the delete of the series row would only clear their link
  async deleteSeries(ids: number[]) {
    if (ids.length === 0) return
    await this.db
      .delete(dutyShiftsTable)
      .where(inArray(dutyShiftsTable.seriesId, ids))
      .execute()
    await this.db
      .delete(dutyShiftSeriesTable)
      .where(inArray(dutyShiftSeriesTable.id, ids))
      .execute()
  }

  async findBySeries(seriesId: number) {
    return await this.db
      .select()
      .from(dutyShiftsTable)
      .where(eq(dutyShiftsTable.seriesId, seriesId))
      .orderBy(asc(dutyShiftsTable.start))
      .execute()
  }
}

export default DutyShiftsTestRepository
