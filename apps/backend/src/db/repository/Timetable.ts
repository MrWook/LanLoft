import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import timetableTable, {
  TimetableTable,
  TimetableTableNew,
} from '../schema/independent/timetable'

export type TimetableUpdateResult = 'updated' | 'notFound' | 'changed'

// The columns hold whole seconds and the list hands them out as stored, so an unchanged entry compares equal
const isLoadedEntry = (stored: TimetableTable, loaded: TimetableTableNew) =>
  stored.title === loaded.title &&
  stored.details === (loaded.details ?? '') &&
  stored.start.getTime() === loaded.start.getTime() &&
  stored.end.getTime() === loaded.end.getTime()

class TimetableRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<TimetableTable[]> {
    return await this.db.select().from(timetableTable).execute()
  }

  async findById(id: number): Promise<TimetableTable | null> {
    const result = await this.db
      .select()
      .from(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()

    return result.length ? result[0] : null
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(timetableTable)
      .where(eq(timetableTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async create(listEntry: TimetableTableNew) {
    const result = await this.db
      .insert(timetableTable)
      .values(listEntry)
      .$returningId()
    return result[0]
  }

  // The entry the form was loaded with is compared with the locked row, so an edit that runs meanwhile is never
  // overwritten unseen. The form sends the entry it was loaded with, so the whole entry is compared field by field,
  // although the table has an updatedAt.
  async update(
    id: number,
    listEntry: Partial<TimetableTableNew>,
    loaded?: TimetableTableNew,
  ): Promise<TimetableUpdateResult> {
    return await this.db.transaction(async (transaction) => {
      const storedRows = await transaction
        .select()
        .from(timetableTable)
        .where(eq(timetableTable.id, id))
        .for('update')
        .execute()
      const stored = storedRows.at(0)
      if (!stored) {
        return 'notFound'
      }
      if (loaded && !isLoadedEntry(stored, loaded)) {
        return 'changed'
      }
      await transaction
        .update(timetableTable)
        .set(listEntry)
        .where(eq(timetableTable.id, id))
        .execute()
      return 'updated'
    })
  }
}

export default TimetableRepository
