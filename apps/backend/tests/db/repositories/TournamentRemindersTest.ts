import { eq } from 'drizzle-orm'
import TournamentRemindersRepository from '../../../src/db/repository/TournamentReminders'
import tournamentRemindersTable from '../../../src/db/schema/tournamentReminders'
import { tournamentsTable } from '../../../src/db/schema/tournament/tournaments'

class TournamentRemindersTestRepository extends TournamentRemindersRepository {
  async findByTournamentId(tournamentId: number) {
    return await this.db
      .select()
      .from(tournamentRemindersTable)
      .where(eq(tournamentRemindersTable.tournamentId, tournamentId))
      .execute()
  }

  async moveTournament(tournamentId: number, startsAt: Date) {
    await this.db
      .update(tournamentsTable)
      .set({ startsAt })
      .where(eq(tournamentsTable.id, tournamentId))
      .execute()
  }
}

export default TournamentRemindersTestRepository
