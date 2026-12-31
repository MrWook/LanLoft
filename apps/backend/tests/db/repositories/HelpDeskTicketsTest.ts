import { inArray } from 'drizzle-orm'
import { HelpDeskCategory } from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import HelpDeskTicketsRepository from '../../../src/db/repository/HelpDeskTickets'
import helpDeskTicketsTable, {
  type HelpDeskTicketsTable,
} from '../../../src/db/schema/helpDeskTickets'

class HelpDeskTicketsTestRepository extends HelpDeskTicketsRepository {
  async seedEntry(
    overwriteEntry: Partial<HelpDeskTicketsTable> & { userId: number },
  ) {
    const createdAt =
      overwriteEntry.createdAt ?? new Date('2031-06-15T10:00:00.000Z')
    const values = {
      category: HelpDeskCategory.OTHER,
      text: 'someText',
      seatLabel: null,
      createdAt,
      queuedAt: createdAt,
      claimedByUserId: null,
      claimedAt: null,
      closedAt: null,
      imageFileId: null,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(helpDeskTicketsTable)
      .values(values)
      .execute()
    return { ...values, id: result[0].insertId }
  }

  // The specs share one table, so each removes only the tickets it made
  async deleteEntries(ids: number[]) {
    if (ids.length === 0) return
    await this.db
      .delete(helpDeskTicketsTable)
      .where(inArray(helpDeskTicketsTable.id, ids))
      .execute()
  }
}

export default HelpDeskTicketsTestRepository
