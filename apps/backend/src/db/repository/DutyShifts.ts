import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm'
import dutyShiftsTable, { type DutyShiftsTable } from '../schema/dutyShifts'
import dutyShiftSeriesTable from '../schema/dutyShiftSeries'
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
  offeredAt: Date | null
  seriesId: number | null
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
  offeredAt: dutyShiftsTable.offeredAt,
  seriesId: dutyShiftsTable.seriesId,
}

// A shift that starts within the lead time and has to be told about, with the holder the last reminder went to
export interface DueDutyShift {
  id: number
  title: string
  userId: number | null
  start: Date
  note: string | null
  remindedUserId: number | null
}

// How a series was made and the shifts it makes
export interface DutySeriesFields {
  title: string
  note: string | null
  firstStart: Date
  lastStart: Date
  durationMinutes: number
  intervalMinutes: number
}

// A deleted shift with the holder to tell, null for a shift nobody held
export interface RemovedShift {
  title: string
  start: Date
  userId: number | null
}

export type RemoveSeriesResult =
  | { status: 'notFound' }
  | {
      status: 'confirmNeeded'
      held: { id: number; title: string; start: Date; holderName: string }[]
    }
  | {
      status: 'deleted'
      kept: number
      removed: RemovedShift[]
    }

export type OfferResult = 'offered' | 'alreadyOffered' | 'notHeld'

export type TakeResult = { previousUserId: number | null } | null

// The shift as the update found it under its lock, which the route compares with the new fields to tell the holders
export interface ShiftBeforeUpdate {
  userId: number | null
  title: string
  start: Date
  end: Date
}

export type UpdateResult =
  | { status: 'updated'; previous: ShiftBeforeUpdate }
  | { status: 'notFound' }
  | { status: 'holderChanged' }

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

  // The series row and all its shifts in one transaction, so a series is never half made. Resolves with the series' id.
  async createSeries(
    series: DutySeriesFields,
    shifts: readonly { start: Date; end: Date }[],
  ): Promise<number> {
    return await this.db.transaction(async (tx) => {
      const created = await tx
        .insert(dutyShiftSeriesTable)
        .values(series)
        .execute()
      const seriesId = created[0].insertId
      await tx
        .insert(dutyShiftsTable)
        .values(
          shifts.map((shift) => ({
            title: series.title,
            userId: null,
            start: shift.start,
            end: shift.end,
            note: series.note,
            seriesId,
          })),
        )
        .execute()
      return seriesId
    })
  }

  // Deletes the shifts of a series that have not started and the series itself and keeps the others, which lose their
  // series. The series row goes too, as the carry-over of the archive rebuilds every series it finds, and would bring
  // a deleted one back next to the started shifts it carries as single ones. The series row and the shifts are locked
  // first, so a second delete waits and then finds nothing and a take can't change a holder between the check and the
  // delete; a delete confirmed against a list that changed meanwhile still deletes, as the holders get a notification.
  // Without confirmHeld, held shifts among the deletable ones stop the delete before anything changed.
  async removeSeries(
    seriesId: number,
    now: Date,
    confirmHeld: boolean,
  ): Promise<RemoveSeriesResult> {
    return await this.db.transaction(async (tx) => {
      const series = await tx
        .select({ id: dutyShiftSeriesTable.id })
        .from(dutyShiftSeriesTable)
        .where(eq(dutyShiftSeriesTable.id, seriesId))
        .for('update')
        .execute()
      if (!series[0]) {
        return { status: 'notFound' }
      }

      const shifts = await tx
        .select({
          id: dutyShiftsTable.id,
          title: dutyShiftsTable.title,
          userId: dutyShiftsTable.userId,
          start: dutyShiftsTable.start,
        })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.seriesId, seriesId))
        .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
        .for('update')
        .execute()
      const deletable = shifts.filter(
        (shift) => shift.start.getTime() > now.getTime(),
      )
      const kept = shifts.filter(
        (shift) => shift.start.getTime() <= now.getTime(),
      )

      const heldIds = deletable.flatMap((shift) =>
        shift.userId === null ? [] : [shift.userId],
      )
      if (heldIds.length > 0 && !confirmHeld) {
        const users = await tx
          .select({
            id: usersTable.id,
            username: usersTable.username,
            nickname: usersTable.nickname,
          })
          .from(usersTable)
          .where(inArray(usersTable.id, heldIds))
          .execute()
        const held = deletable.flatMap((shift) => {
          const user = users.find((entry) => entry.id === shift.userId)
          return user
            ? [
                {
                  id: shift.id,
                  title: shift.title,
                  start: shift.start,
                  holderName: user.nickname ?? user.username,
                },
              ]
            : []
        })
        return { status: 'confirmNeeded', held }
      }

      if (deletable.length > 0) {
        await tx
          .delete(dutyShiftsTable)
          .where(
            inArray(
              dutyShiftsTable.id,
              deletable.map((shift) => shift.id),
            ),
          )
          .execute()
      }
      if (kept.length > 0) {
        await tx
          .update(dutyShiftsTable)
          .set({ seriesId: null })
          .where(
            inArray(
              dutyShiftsTable.id,
              kept.map((shift) => shift.id),
            ),
          )
          .execute()
      }
      await tx
        .delete(dutyShiftSeriesTable)
        .where(eq(dutyShiftSeriesTable.id, seriesId))
        .execute()
      return {
        status: 'deleted',
        kept: kept.length,
        removed: deletable.map((shift) => ({
          title: shift.title,
          start: shift.start,
          userId: shift.userId,
        })),
      }
    })
  }

  // Not found when the shift is gone, e.g. removed after the route read it. The holder changed when it is no longer
  // the one the form loaded, as a take or another edit came first; the row is locked, so none can come in between.
  // A new holder starts without an offer, while an edit that keeps the holder keeps the offer. The offer is cleared
  // in a statement of its own, as MySQL would judge it against the new userId if both were assigned in one.
  async update(
    id: number,
    fields: DutyShiftFields,
    expectedUserId: number | null,
  ): Promise<UpdateResult> {
    return await this.db.transaction(async (tx) => {
      const locked = await tx
        .select({
          userId: dutyShiftsTable.userId,
          title: dutyShiftsTable.title,
          start: dutyShiftsTable.start,
          end: dutyShiftsTable.end,
        })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .for('update')
        .execute()
      const previous = locked.at(0)
      if (!previous) {
        return { status: 'notFound' }
      }
      if (previous.userId !== expectedUserId) {
        return { status: 'holderChanged' }
      }

      await tx
        .update(dutyShiftsTable)
        .set({ offeredAt: null })
        .where(
          and(
            eq(dutyShiftsTable.id, id),
            sql`NOT (${dutyShiftsTable.userId} <=> ${fields.userId})`,
          ),
        )
        .execute()
      // A start moved later gives the reminder and the notice about a missing holder their chance again, as both were
      // sent for the earlier start. An earlier start keeps them, the notification was as early or earlier already.
      const isMovedLater = fields.start.getTime() > previous.start.getTime()
      await tx
        .update(dutyShiftsTable)
        .set(
          isMovedLater
            ? { ...fields, remindedUserId: null, unheldNotifiedAt: null }
            : fields,
        )
        .where(eq(dutyShiftsTable.id, id))
        .execute()
      return { status: 'updated', previous }
    })
  }

  // The database decides whether the offer is news: only the update that finds no offer yet counts as a fresh one, so
  // of two offers at once exactly one reports it. The first offer time stays on a repeated offer, which still succeeds.
  // Not held when the user does not hold the shift or it has started. The row is locked first, so a withdraw can't
  // land between the two updates and leave a repeated offer answered for an offer that is gone.
  async offer(id: number, userId: number, now: Date): Promise<OfferResult> {
    return await this.db.transaction(async (tx) => {
      await tx
        .select({ id: dutyShiftsTable.id })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .for('update')
        .execute()
      const fresh = await tx
        .update(dutyShiftsTable)
        .set({ offeredAt: now })
        .where(
          and(
            this.heldNotStarted(id, userId, now),
            isNull(dutyShiftsTable.offeredAt),
          ),
        )
        .execute()
      if (fresh[0].affectedRows > 0) {
        return 'offered'
      }

      // The connection counts matched rows, so this finds a held shift that is offered already.
      const repeated = await tx
        .update(dutyShiftsTable)
        .set({ offeredAt: sql`${dutyShiftsTable.offeredAt}` })
        .where(this.heldNotStarted(id, userId, now))
        .execute()
      return repeated[0].affectedRows > 0 ? 'alreadyOffered' : 'notHeld'
    })
  }

  async withdraw(id: number, userId: number, now: Date): Promise<boolean> {
    const result = await this.db
      .update(dutyShiftsTable)
      .set({ offeredAt: null })
      .where(this.heldNotStarted(id, userId, now))
      .execute()
    return result[0].affectedRows > 0
  }

  // One conditional update decides who wins, so two takers at once can not both succeed.
  // The holder is refused by the user condition: the connection counts matched rows, so it would match otherwise.
  // The row is locked before the update, so the holder read is the one the take replaced, not one an edit or another
  // take changed meanwhile. Null when the take missed, else the previous holder, null for an unassigned shift.
  async take(id: number, userId: number, now: Date): Promise<TakeResult> {
    return await this.db.transaction(async (tx) => {
      const locked = await tx
        .select({ userId: dutyShiftsTable.userId })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .for('update')
        .execute()
      const result = await tx
        .update(dutyShiftsTable)
        .set({ userId, offeredAt: null })
        .where(
          and(
            eq(dutyShiftsTable.id, id),
            gt(dutyShiftsTable.start, now),
            or(
              isNull(dutyShiftsTable.userId),
              and(
                isNotNull(dutyShiftsTable.offeredAt),
                ne(dutyShiftsTable.userId, userId),
              ),
            ),
          ),
        )
        .execute()
      if (result[0].affectedRows === 0) {
        return null
      }
      return { previousUserId: locked[0]?.userId ?? null }
    })
  }

  private startsWithin(now: Date, leadMinutes: number) {
    return and(
      gt(dutyShiftsTable.start, now),
      lte(
        dutyShiftsTable.start,
        new Date(now.getTime() + leadMinutes * 60_000),
      ),
    )
  }

  // The shifts that start within the lead time, have a holder and were not reminded for that holder yet
  async findDueReminders(
    now: Date,
    leadMinutes: number,
  ): Promise<DueDutyShift[]> {
    return await this.db
      .select({
        id: dutyShiftsTable.id,
        title: dutyShiftsTable.title,
        userId: dutyShiftsTable.userId,
        start: dutyShiftsTable.start,
        note: dutyShiftsTable.note,
        remindedUserId: dutyShiftsTable.remindedUserId,
      })
      .from(dutyShiftsTable)
      .where(
        and(
          this.startsWithin(now, leadMinutes),
          isNotNull(dutyShiftsTable.userId),
          sql`NOT (${dutyShiftsTable.remindedUserId} <=> ${dutyShiftsTable.userId})`,
        ),
      )
      .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
      .execute()
  }

  // The shifts that start within the lead time, have no holder and whose orga was not told yet
  async findDueUnheld(now: Date, leadMinutes: number): Promise<DueDutyShift[]> {
    return await this.db
      .select({
        id: dutyShiftsTable.id,
        title: dutyShiftsTable.title,
        userId: dutyShiftsTable.userId,
        start: dutyShiftsTable.start,
        note: dutyShiftsTable.note,
        remindedUserId: dutyShiftsTable.remindedUserId,
      })
      .from(dutyShiftsTable)
      .where(
        and(
          this.startsWithin(now, leadMinutes),
          isNull(dutyShiftsTable.userId),
          isNull(dutyShiftsTable.unheldNotifiedAt),
        ),
      )
      .orderBy(asc(dutyShiftsTable.start), asc(dutyShiftsTable.id))
      .execute()
  }

  // The conditional update decides who marks the shift: false when another tick marked it first, i.e. remindedUserId
  // is no longer the one the read saw
  async markReminded(
    id: number,
    userId: number,
    previous: number | null,
  ): Promise<boolean> {
    const result = await this.db
      .update(dutyShiftsTable)
      .set({ remindedUserId: userId })
      .where(
        and(
          eq(dutyShiftsTable.id, id),
          sql`${dutyShiftsTable.remindedUserId} <=> ${previous}`,
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  async markUnheldNotified(id: number): Promise<boolean> {
    const result = await this.db
      .update(dutyShiftsTable)
      .set({ unheldNotifiedAt: new Date() })
      .where(
        and(
          eq(dutyShiftsTable.id, id),
          isNull(dutyShiftsTable.unheldNotifiedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  private heldNotStarted(id: number, userId: number, now: Date) {
    return and(
      eq(dutyShiftsTable.id, id),
      eq(dutyShiftsTable.userId, userId),
      gt(dutyShiftsTable.start, now),
    )
  }

  // The row is locked and read in the delete's transaction, so the holder returned is the one the delete took the
  // shift from, not one a take or an edit replaced after a read before it. Null when the shift is gone.
  async remove(id: number): Promise<RemovedShift | null> {
    return await this.db.transaction(async (tx) => {
      const locked = await tx
        .select({
          title: dutyShiftsTable.title,
          start: dutyShiftsTable.start,
          userId: dutyShiftsTable.userId,
        })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .for('update')
        .execute()
      const shift = locked.at(0)
      if (!shift) {
        return null
      }

      await tx
        .delete(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .execute()
      return shift
    })
  }
}

export default DutyShiftsRepository
