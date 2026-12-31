import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, gt, lte } from 'drizzle-orm'
import dutyShiftsTable, { type DutyShiftsTable } from '../schema/dutyShifts'
import usersTable from '../schema/users'
import isMissingReference from '../isMissingReference'

// Whether a write failed as its user was deleted after the route checked them
export const isMissingShiftUser = (error: unknown): boolean =>
  isMissingReference(error, 'dutyShifts_userId_users_id_fkey')

export interface DutyShiftFields {
  title: string
  userId: number | null
  start: Date
  end: Date
  note: string | null
}

// The user columns are null for a shift nobody is assigned to, also after the assigned user was deleted
export interface DutyShiftRow extends DutyShiftFields {
  id: number
  userUsername: string | null
  userNickname: string | null
}

const rowColumns = {
  id: dutyShiftsTable.id,
  title: dutyShiftsTable.title,
  userId: dutyShiftsTable.userId,
  userUsername: usersTable.username,
  userNickname: usersTable.nickname,
  start: dutyShiftsTable.start,
  end: dutyShiftsTable.end,
  note: dutyShiftsTable.note,
}

class DutyShiftsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  private selectRows() {
    return this.db
      .select(rowColumns)
      .from(dutyShiftsTable)
      .leftJoin(usersTable, eq(dutyShiftsTable.userId, usersTable.id))
  }

  async findAll(): Promise<DutyShiftRow[]> {
    return await this.selectRows()
      .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
      .execute()
  }

  // A shift runs from its start up to, but not including, its end, so one over midnight runs across the day change.
  // The next one is the earliest that starts after now, so a shift starting this very moment counts as running.
  async findRunningAndNext(
    now: Date,
  ): Promise<{ running: DutyShiftRow[]; next: DutyShiftRow | null }> {
    const running = await this.selectRows()
      .where(and(lte(dutyShiftsTable.start, now), gt(dutyShiftsTable.end, now)))
      .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
      .execute()
    const next = await this.selectRows()
      .where(gt(dutyShiftsTable.start, now))
      .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
      .limit(1)
      .execute()

    return { running, next: next[0] ?? null }
  }

  async findById(id: number): Promise<DutyShiftsTable | null> {
    const result = await this.db
      .select()
      .from(dutyShiftsTable)
      .where(eq(dutyShiftsTable.id, id))
      .limit(1)
      .execute()
    return result[0] ?? null
  }

  async create(fields: DutyShiftFields): Promise<number> {
    const result = await this.db
      .insert(dutyShiftsTable)
      .values(fields)
      .execute()
    return result[0].insertId
  }

  // False when the shift is gone, e.g. removed after the route read it
  async update(id: number, fields: DutyShiftFields): Promise<boolean> {
    const result = await this.db
      .update(dutyShiftsTable)
      .set(fields)
      .where(eq(dutyShiftsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(dutyShiftsTable)
      .where(eq(dutyShiftsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default DutyShiftsRepository
