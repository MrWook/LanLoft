import { eq } from 'drizzle-orm'
import { TournamentMode } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentTemplatesRepository from '../../../src/db/repository/TournamentTemplates'
import tournamentTemplatesTable, {
  type TournamentTemplatesTable,
} from '../../../src/db/schema/tournament/tournamentTemplates'

class TournamentTemplatesTestRepository extends TournamentTemplatesRepository {
  async seedEntry(overwriteEntry?: Partial<TournamentTemplatesTable>) {
    const values = {
      name: 'someTemplate',
      gameName: null,
      mode: TournamentMode.SINGLE_ELIMINATION,
      teamSize: 2,
      minTeamSize: 1,
      maxTeams: null,
      description: 'someDescription',
      rules: 'someRules',
      settings: {},
      startOffsetMinutes: null,
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(tournamentTemplatesTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteEntry(id: number) {
    await this.db
      .delete(tournamentTemplatesTable)
      .where(eq(tournamentTemplatesTable.id, id))
      .execute()
  }
}

export default TournamentTemplatesTestRepository
