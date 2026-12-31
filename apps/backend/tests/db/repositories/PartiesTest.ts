import { eq } from 'drizzle-orm'
import PartiesRepository from '../../../src/db/repository/Parties'
import partiesTable from '../../../src/db/schema/independent/parties'
import { PARTY_RECAP_VERSION } from '@repo/shared/src/api/general/parties/partyRecap.schema'
import type { PartyRecap } from '@repo/shared/src/api/general/parties/partyRecap.schema'

export const emptyRecap = (): PartyRecap => ({
  version: PARTY_RECAP_VERSION,
  topGames: [],
  tournaments: [],
  polls: [],
  orders: { count: 0, topItems: [] },
  money: {
    itemTotals: [],
    revenue: [],
    discounts: [],
    totalGiven: 0,
    balance: { topUps: 0, payouts: 0, spent: 0, outstanding: 0, debt: 0 },
  },
  attendees: { registered: 0, checkedIn: 0 },
})

class PartiesTestRepository extends PartiesRepository {
  async deleteEntry(id: number) {
    await this.db.delete(partiesTable).where(eq(partiesTable.id, id)).execute()
  }

  async setCreatedAt(id: number, createdAt: Date) {
    await this.db
      .update(partiesTable)
      .set({ createdAt })
      .where(eq(partiesTable.id, id))
      .execute()
  }
}

export default PartiesTestRepository
