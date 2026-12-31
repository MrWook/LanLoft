import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  asc,
  eq,
  gt,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from 'drizzle-orm'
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
  offeredAt: Date | null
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

export type OfferResult = 'offered' | 'alreadyOffered' | 'notHeld'

export type TakeResult = { previousUserId: number | null } | null

export type UpdateResult = 'updated' | 'notFound' | 'holderChanged'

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
          start: dutyShiftsTable.start,
        })
        .from(dutyShiftsTable)
        .where(eq(dutyShiftsTable.id, id))
        .for('update')
        .execute()
      if (!locked[0]) {
        return 'notFound'
      }
      if (locked[0].userId !== expectedUserId) {
        return 'holderChanged'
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
      const isMovedLater = fields.start.getTime() > locked[0].start.getTime()
      await tx
        .update(dutyShiftsTable)
        .set(
          isMovedLater
            ? { ...fields, remindedUserId: null, unheldNotifiedAt: null }
            : fields,
        )
        .where(eq(dutyShiftsTable.id, id))
        .execute()
      return 'updated'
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

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(dutyShiftsTable)
      .where(eq(dutyShiftsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default DutyShiftsRepository
