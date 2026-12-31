import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, gt, inArray, isNull, lte, ne, or } from 'drizzle-orm'
import timetableRemindersTable from '../schema/timetableReminders'
import timetableTable from '../schema/independent/timetable'
import isMissingReference from '../isMissingReference'

export interface DueTimetableReminder {
  timetableId: number
  title: string
  start: Date
  userIds: number[]
}

class TimetableRemindersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Answers false when the entry was deleted after the route read it, whose foreign key error would else answer 500
  async set(
    timetableId: number,
    userId: number,
    remind: boolean,
  ): Promise<boolean> {
    if (remind) {
      // a reminder that is set again keeps its sentFor, so it doesn't fire twice for one start
      try {
        await this.db
          .insert(timetableRemindersTable)
          .values({ timetableId, userId })
          .onDuplicateKeyUpdate({ set: { timetableId } })
      } catch (error) {
        if (
          isMissingReference(
            error,
            'timetableReminders_timetableId_timetable_id_fkey',
          )
        ) {
          return false
        }
        throw error
      }
      return true
    }
    await this.db
      .delete(timetableRemindersTable)
      .where(
        and(
          eq(timetableRemindersTable.timetableId, timetableId),
          eq(timetableRemindersTable.userId, userId),
        ),
      )
    return true
  }

  async findForUser(userId: number): Promise<number[]> {
    const rows = await this.db
      .select({ timetableId: timetableRemindersTable.timetableId })
      .from(timetableRemindersTable)
      .where(eq(timetableRemindersTable.userId, userId))
      .execute()
    return rows.map((row) => row.timetableId)
  }

  // The reminders of the entries that start within the lead time and are not over the start yet, whose start differs
  // from the one they were sent for.
  async findDue(
    now: Date,
    leadMinutes: number,
  ): Promise<DueTimetableReminder[]> {
    const rows = await this.db
      .select({
        timetableId: timetableTable.id,
        title: timetableTable.title,
        start: timetableTable.start,
        userId: timetableRemindersTable.userId,
      })
      .from(timetableRemindersTable)
      .innerJoin(
        timetableTable,
        eq(timetableTable.id, timetableRemindersTable.timetableId),
      )
      .where(
        and(
          gt(timetableTable.start, now),
          lte(
            timetableTable.start,
            new Date(now.getTime() + leadMinutes * 60_000),
          ),
          or(
            isNull(timetableRemindersTable.sentFor),
            ne(timetableRemindersTable.sentFor, timetableTable.start),
          ),
        ),
      )
      .execute()

    const byEntry = new Map<number, DueTimetableReminder>()
    for (const row of rows) {
      const entry = byEntry.get(row.timetableId) ?? {
        timetableId: row.timetableId,
        title: row.title,
        start: row.start,
        userIds: [],
      }
      entry.userIds.push(row.userId)
      byEntry.set(row.timetableId, entry)
    }
    return [...byEntry.values()]
  }

  // Stores the start as sentFor of the reminders of the notified users, so the next poll finds nothing due for them until
  // the entry moves. A reminder set while the notification was going out is left alone and is sent at the next poll.
  async markSent(timetableId: number, start: Date, userIds: number[]) {
    if (userIds.length === 0) {
      return
    }
    await this.db
      .update(timetableRemindersTable)
      .set({ sentFor: start })
      .where(
        and(
          eq(timetableRemindersTable.timetableId, timetableId),
          inArray(timetableRemindersTable.userId, userIds),
        ),
      )
  }
}

export default TimetableRemindersRepository
