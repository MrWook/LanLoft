import type { MySql2Database } from 'drizzle-orm/mysql2'
import { aliasedTable, and, asc, count, desc, eq, isNull } from 'drizzle-orm'
import type { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import helpDeskTicketsTable, {
  type HelpDeskTicketsTable,
} from '../schema/helpDeskTickets'
import usersTable from '../schema/users'

export interface HelpDeskTicketFields {
  userId: number
  category: HelpDeskCategory
  text: string
  seatLabel: string | null
  createdAt: Date
}

// The claimer columns are null for a ticket nobody holds, also after the claimer was deleted
export interface HelpDeskTicketRow {
  id: number
  userId: number
  category: HelpDeskCategory
  text: string
  seatLabel: string | null
  createdAt: Date
  claimedByUserId: number | null
  claimedAt: Date | null
  closedAt: Date | null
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
  claimedByUserId: helpDeskTicketsTable.claimedByUserId,
  claimedAt: helpDeskTicketsTable.claimedAt,
  closedAt: helpDeskTicketsTable.closedAt,
  askerUsername: usersTable.username,
  askerNickname: usersTable.nickname,
  claimerUsername: claimerAlias.username,
  claimerNickname: claimerAlias.nickname,
}

class HelpDeskTicketsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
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
      .values(fields)
      .execute()
    return result[0].insertId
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
    return await this.selectRows()
      .where(eq(helpDeskTicketsTable.userId, userId))
      .orderBy(
        desc(helpDeskTicketsTable.createdAt),
        desc(helpDeskTicketsTable.id),
      )
      .execute()
  }

  // Oldest first, so the queue is first come, first served
  async findUnclosed(): Promise<HelpDeskTicketRow[]> {
    return await this.selectRows()
      .where(isNull(helpDeskTicketsTable.closedAt))
      .orderBy(
        asc(helpDeskTicketsTable.createdAt),
        asc(helpDeskTicketsTable.id),
      )
      .execute()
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
  // is. False when the ticket is gone, closed or not held by this claimer.
  async release(id: number, claimerId: number): Promise<boolean> {
    const result = await this.db
      .update(helpDeskTicketsTable)
      .set({ claimedByUserId: null, claimedAt: null })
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

  // Null when the ticket is gone or already closed. Returns the claimer of the moment of the close, read under the lock,
  // so a claim or a release in between can't send the withdrawal to the wrong orga.
  async close(
    id: number,
    now: Date,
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
          .set({ closedAt: now })
          .where(eq(helpDeskTicketsTable.id, id))
          .execute()
        return { claimedByUserId: ticket.claimedByUserId }
      },
      { isolationLevel: 'read committed' },
    )
  }
}

export default HelpDeskTicketsRepository
