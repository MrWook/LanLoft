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

export type OfferResult = 'offered' | 'alreadyOffered' | 'notHeld'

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

  // False when the shift is gone, e.g. removed after the route read it.
  // A new holder starts without an offer, while an edit that keeps the holder keeps the offer. The offer is cleared
  // in a statement of its own, as MySQL would judge it against the new userId if both were assigned in one.
  async update(id: number, fields: DutyShiftFields): Promise<boolean> {
    return await this.db.transaction(async (tx) => {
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
      const result = await tx
        .update(dutyShiftsTable)
        .set(fields)
        .where(eq(dutyShiftsTable.id, id))
        .execute()
      return result[0].affectedRows > 0
    })
  }

  // The database decides whether the offer is news: only the update that finds no offer yet counts as a fresh one, so
  // of two offers at once exactly one reports it. The first offer time stays on a repeated offer, which still succeeds.
  // Not held when the user does not hold the shift or it has started.
  async offer(id: number, userId: number, now: Date): Promise<OfferResult> {
    const fresh = await this.db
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
    const repeated = await this.db
      .update(dutyShiftsTable)
      .set({ offeredAt: sql`${dutyShiftsTable.offeredAt}` })
      .where(this.heldNotStarted(id, userId, now))
      .execute()
    return repeated[0].affectedRows > 0 ? 'alreadyOffered' : 'notHeld'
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
  async take(id: number, userId: number, now: Date): Promise<boolean> {
    const result = await this.db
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
