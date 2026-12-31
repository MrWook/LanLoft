import EtiGameSessionsRepository from '../../../src/db/repository/EtiGameSessions'
import etiGameSessionsTable, {
  EtiGameSession,
} from '../../../src/db/schema/independent/etiGameSessions'

class EtiGameSessionsTestRepository extends EtiGameSessionsRepository {
  // The player has to exist: the session's foreign key points at it.
  async seedEntry(
    overwriteEntry: Partial<EtiGameSession> & Pick<EtiGameSession, 'playerId'>,
  ) {
    const values = {
      etiGameId: 'aoe',
      startedAt: new Date(),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(etiGameSessionsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where -- the helper empties the table on purpose
    await this.db.delete(etiGameSessionsTable).execute()
  }
}

export default EtiGameSessionsTestRepository
