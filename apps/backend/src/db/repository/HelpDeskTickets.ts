import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  aliasedTable,
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  type SQL,
} from 'drizzle-orm'
import type { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import helpDeskTicketsTable, {
  type HelpDeskTicketsTable,
} from '../schema/helpDeskTickets'
import usersTable from '../schema/users'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingPlansTable from '../schema/seating/seatingPlans'
import filesTable from '../schema/independent/files'
import type { Executor } from './chat/ChatConversations'

export interface HelpDeskTicketFields {
  userId: number
  category: HelpDeskCategory
  text: string
  seatLabel: string | null
  createdAt: Date
  // the file row of the attached picture, null without one
  imageFileId: number | null
}

// The claimer columns are null for a ticket nobody holds, also after the claimer was deleted
export interface HelpDeskTicketRow extends HelpDeskTicketBaseRow {
  // The seat the asker has now on the active plan, null without one. It can differ from seatLabel, which is the seat
  // of the moment they filed the ticket.
  currentSeatId: number | null
  currentSeatLabel: string | null
}

interface HelpDeskTicketBaseRow {
  id: number
  userId: number
  category: HelpDeskCategory
  text: string
  seatLabel: string | null
  createdAt: Date
  queuedAt: Date
  reminderStage: number
  claimedByUserId: number | null
  claimedAt: Date | null
  closedAt: Date | null
  answer: string | null
  imageFileId: number | null
  askerUsername: string
  askerNickname: string | null
  claimerUsername: string | null
  claimerNickname: string | null
}

const claimerAlias = aliasedTable(usersTable, 'claimer')

const rowColumns = {
  id: helpDeskTicketsTable.id,
  userId: helpDeskTicketsTable.userId,
  category: helpDeskTicketsTable.category,
  text: helpDeskTicketsTable.text,
  seatLabel: helpDeskTicketsTable.seatLabel,
  createdAt: helpDeskTicketsTable.createdAt,
  queuedAt: helpDeskTicketsTable.queuedAt,
  reminderStage: helpDeskTicketsTable.reminderStage,
  claimedByUserId: helpDeskTicketsTable.claimedByUserId,
  claimedAt: helpDeskTicketsTable.claimedAt,
  closedAt: helpDeskTicketsTable.closedAt,
  answer: helpDeskTicketsTable.answer,
  imageFileId: helpDeskTicketsTable.imageFileId,
  askerUsername: usersTable.username,
  askerNickname: usersTable.nickname,
  claimerUsername: claimerAlias.username,
  claimerNickname: claimerAlias.nickname,
}

export interface DueHelpDeskReminder {
  id: number
  userId: number
  text: string
  seatLabel: string | null
  reminderStage: number
  nextStage: 1 | 2
}

class HelpDeskTicketsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Only the active plan's seats count, a seat of another plan is a plan in preparation
  private async withCurrentSeats(
    rows: readonly HelpDeskTicketBaseRow[],
  ): Promise<HelpDeskTicketRow[]> {
    if (rows.length === 0) {
      return []
    }
    const seats = await this.db
      .select({
        userId: seatingOccupantsTable.userId,
        id: seatingSeatsTable.id,
        label: seatingSeatsTable.label,
      })
      .from(seatingOccupantsTable)
      .innerJoin(
        seatingSeatsTable,
        eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
      )
      .innerJoin(
        seatingElementsTable,
        eq(seatingSeatsTable.elementId, seatingElementsTable.id),
      )
      .innerJoin(
        seatingPlansTable,
        eq(seatingElementsTable.planId, seatingPlansTable.id),
      )
      .where(
        and(
          eq(seatingPlansTable.isActive, true),
          inArray(seatingOccupantsTable.userId, [
            ...new Set(rows.map((row) => row.userId)),
          ]),
        ),
      )
      .execute()
    const seatByUser = new Map(seats.map((seat) => [seat.userId, seat]))
    return rows.map((row) => {
      const seat = seatByUser.get(row.userId)
      return {
        ...row,
        currentSeatId: seat?.id ?? null,
        currentSeatLabel: seat?.label ?? null,
      }
    })
  }

  private selectRows() {
    return this.db
      .select(rowColumns)
      .from(helpDeskTicketsTable)
      .innerJoin(usersTable, eq(helpDeskTicketsTable.userId, usersTable.id))
      .leftJoin(
        claimerAlias,
        eq(helpDeskTicketsTable.claimedByUserId, claimerAlias.id),
      )
  }

  async create(fields: HelpDeskTicketFields): Promise<number> {
    const result = await this.db
      .insert(helpDeskTicketsTable)
      .values({ ...fields, queuedAt: fields.createdAt })
      .execute()
    return result[0].insertId
  }

  // Deletes the file rows of the pictures of the tickets that match and returns their stored paths, for the caller to
  // remove the files once its transaction committed. The tickets keep no picture then.
  private async removeImageFiles(
    executor: Executor,
    condition?: SQL,
  ): Promise<string[]> {
    const images = await executor
      .select({ id: filesTable.id, filePath: filesTable.filePath })
      .from(helpDeskTicketsTable)
      .innerJoin(
        filesTable,
        eq(helpDeskTicketsTable.imageFileId, filesTable.id),
      )
      .where(and(isNotNull(helpDeskTicketsTable.imageFileId), condition))
      .execute()
    if (images.length === 0) {
      return []
    }
    await executor
      .delete(filesTable)
      .where(
        inArray(
          filesTable.id,
          images.map((image) => image.id),
        ),
      )
      .execute()
    return images.map((image) => image.filePath)
  }

  // The tickets of a user that is about to be deleted
  async removeImageFilesOfUser(
    userId: number,
    executor: Executor = this.db,
  ): Promise<string[]> {
    return await this.removeImageFiles(
      executor,
      eq(helpDeskTicketsTable.userId, userId),
    )
  }

  // Every ticket, for the wipe of a party
  async removeAllImageFiles(executor: Executor = this.db): Promise<string[]> {
    return await this.removeImageFiles(executor)
  }

  // The stored path of the picture of a ticket, null when it has none
  async findImagePath(id: number): Promise<string | null> {
    const result = await this.db
      .select({ filePath: filesTable.filePath })
      .from(helpDeskTicketsTable)
      .innerJoin(
        filesTable,
        eq(helpDeskTicketsTable.imageFileId, filesTable.id),
      )
      .where(eq(helpDeskTicketsTable.id, id))
      .limit(1)
      .execute()
    return result.at(0)?.filePath ?? null
  }

  async findById(id: number): Promise<HelpDeskTicketsTable | null> {
    const result = await this.db
      .select()
      .from(helpDeskTicketsTable)
      .where(eq(helpDeskTicketsTable.id, id))
      .limit(1)
      .execute()
    return result[0] ?? null
  }

  // Newest first
  async findByUser(userId: number): Promise<HelpDeskTicketRow[]> {
    const rows = await this.selectRows()
      .where(eq(helpDeskTicketsTable.userId, userId))
      .orderBy(
        desc(helpDeskTicketsTable.createdAt),
        desc(helpDeskTicketsTable.id),
      )
      .execute()
    return await this.withCurrentSeats(rows)
  }

  // Oldest first, so the queue is first come, first served
  async findUnclosed(): Promise<HelpDeskTicketRow[]> {
    const rows = await this.selectRows()
      .where(isNull(helpDeskTicketsTable.closedAt))
      .orderBy(
        asc(helpDeskTicketsTable.createdAt),
        asc(helpDeskTicketsTable.id),
      )
      .execute()
    return await this.withCurrentSeats(rows)
  }

  async countUnclosedByUser(userId: number): Promise<number> {
    const result = await this.db
      .select({ total: count() })
      .from(helpDeskTicketsTable)
      .where(
        and(
          eq(helpDeskTicketsTable.userId, userId),
          isNull(helpDeskTicketsTable.closedAt),
        ),
      )
      .execute()
    return result[0].total
  }

  // The tickets no orga holds yet
  async countOpen(): Promise<number> {
    const result = await this.db
      .select({ total: count() })
      .from(helpDeskTicketsTable)
      .where(
        and(
          isNull(helpDeskTicketsTable.claimedByUserId),
          isNull(helpDeskTicketsTable.closedAt),
        ),
      )
      .execute()
    return result[0].total
  }

  // One conditional update, so of two orgas claiming at once only one wins. False when the ticket is gone, held or
  // closed.
  async claim(id: number, userId: number, now: Date): Promise<boolean> {
    const result = await this.db
      .update(helpDeskTicketsTable)
      .set({ claimedByUserId: userId, claimedAt: now })
      .where(
        and(
          eq(helpDeskTicketsTable.id, id),
          isNull(helpDeskTicketsTable.claimedByUserId),
          isNull(helpDeskTicketsTable.closedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // One conditional update on the claimer the caller read, so a ticket claimed again or closed in between stays as it
  // is. False when the ticket is gone, closed or not held by this claimer. The ticket joins the queue again, so the
  // reminders start over.
  async release(id: number, claimerId: number, now: Date): Promise<boolean> {
    const result = await this.db
      .update(helpDeskTicketsTable)
      .set({
        claimedByUserId: null,
        claimedAt: null,
        queuedAt: now,
        reminderStage: 0,
      })
      .where(
        and(
          eq(helpDeskTicketsTable.id, id),
          eq(helpDeskTicketsTable.claimedByUserId, claimerId),
          isNull(helpDeskTicketsTable.closedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The open tickets whose next reminder is due: the first after the delay, the second after twice the delay, both
  // counted from queuedAt. A ticket at stage 0 that is past twice the delay gets the first stage only, the second
  // follows once the stage is raised, so no ticket jumps straight to the orga. A ticket whose claimer was deleted is
  // open again with its old queuedAt, so it is usually overdue at once and follows the same two steps.
  async findDueReminders(
    now: Date,
    delayMinutes: number,
  ): Promise<DueHelpDeskReminder[]> {
    const delayMs = delayMinutes * 60_000
    const rows = await this.db
      .select({
        id: helpDeskTicketsTable.id,
        userId: helpDeskTicketsTable.userId,
        text: helpDeskTicketsTable.text,
        seatLabel: helpDeskTicketsTable.seatLabel,
        reminderStage: helpDeskTicketsTable.reminderStage,
      })
      .from(helpDeskTicketsTable)
      .where(
        and(
          isNull(helpDeskTicketsTable.claimedByUserId),
          isNull(helpDeskTicketsTable.closedAt),
          or(
            and(
              eq(helpDeskTicketsTable.reminderStage, 0),
              lte(
                helpDeskTicketsTable.queuedAt,
                new Date(now.getTime() - delayMs),
              ),
            ),
            and(
              eq(helpDeskTicketsTable.reminderStage, 1),
              lte(
                helpDeskTicketsTable.queuedAt,
                new Date(now.getTime() - 2 * delayMs),
              ),
            ),
          ),
        ),
      )
      .orderBy(asc(helpDeskTicketsTable.queuedAt), asc(helpDeskTicketsTable.id))
      .execute()
    return rows.map((row) => ({
      ...row,
      nextStage: row.reminderStage === 0 ? 1 : 2,
    }))
  }

  // One conditional update on the stage the caller read, so of two ticks only one raises it and sends the reminder.
  // False when the stage moved on, the ticket is claimed or closed, or it is gone.
  async advanceReminderStage(id: number, from: 0 | 1): Promise<boolean> {
    const result = await this.db
      .update(helpDeskTicketsTable)
      .set({ reminderStage: from + 1 })
      .where(
        and(
          eq(helpDeskTicketsTable.id, id),
          eq(helpDeskTicketsTable.reminderStage, from),
          isNull(helpDeskTicketsTable.claimedByUserId),
          isNull(helpDeskTicketsTable.closedAt),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // The answer is the duty's word to the asker, null for a withdrawal or a close without one.
  // Null when the ticket is gone or already closed. Returns the claimer of the moment of the close, read under the lock,
  // so a claim or a release in between can't send the withdrawal to the wrong orga.
  async close(
    id: number,
    now: Date,
    answer: string | null,
  ): Promise<{ claimedByUserId: number | null } | null> {
    return await this.db.transaction(
      async (transaction) => {
        const tickets = await transaction
          .select({
            claimedByUserId: helpDeskTicketsTable.claimedByUserId,
            closedAt: helpDeskTicketsTable.closedAt,
          })
          .from(helpDeskTicketsTable)
          .where(eq(helpDeskTicketsTable.id, id))
          .for('update')
          .execute()
        const ticket = tickets.at(0)
        if (ticket?.closedAt !== null) {
          return null
        }
        await transaction
          .update(helpDeskTicketsTable)
          .set({ closedAt: now, answer })
          .where(eq(helpDeskTicketsTable.id, id))
          .execute()
        return { claimedByUserId: ticket.claimedByUserId }
      },
      { isolationLevel: 'read committed' },
    )
  }
}

export default HelpDeskTicketsRepository
