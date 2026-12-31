import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import gamesTable, {
  GamesTable,
  GamesTableNew,
} from '../schema/independent/games'
import tournamentsTable from '../schema/tournament/tournaments'
import gameSearchTable from '../schema/gameSearch'

class GamesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<GamesTable[]> {
    const result = await this.db.select().from(gamesTable).execute()
    return result
  }

  async findByName(name: string): Promise<GamesTable | null> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async add(data: GamesTableNew): Promise<GamesTable> {
    const result = await this.db.insert(gamesTable).values(data).execute()

    return {
      ...result[0],
      ...data,
    } as GamesTable
  }

  async update(name: string, data: Partial<GamesTableNew>): Promise<void> {
    await this.db
      .update(gamesTable)
      .set(data)
      .where(eq(gamesTable.name, name))
      .execute()
  }

  async remove(name: string): Promise<boolean> {
    const result = await this.db
      .delete(gamesTable)
      .where(eq(gamesTable.name, name))
      .execute()
    return result[0].affectedRows > 0
  }

  async addMany(data: GamesTableNew[]): Promise<void> {
    if (data.length === 0) return
    await this.db.insert(gamesTable).values(data).execute()
  }

  // Moves the merged ids, the tournaments and the game searches onto the target
  // and removes the source in one transaction, so a failure cannot leave both
  // games with the same ids, the removal cannot take the game off its
  // tournaments and cannot delete its searches
  async merge(
    targetName: string,
    sourceName: string,
    mergeData: Partial<GamesTableNew>,
  ): Promise<void> {
    await this.db.transaction(async (transaction) => {
      await transaction
        .update(gamesTable)
        .set(mergeData)
        .where(eq(gamesTable.name, targetName))
        .execute()
      await transaction
        .update(tournamentsTable)
        .set({ gameName: targetName })
        .where(eq(tournamentsTable.gameName, sourceName))
        .execute()
      await transaction
        .update(gameSearchTable)
        .set({ gameName: targetName })
        .where(eq(gameSearchTable.gameName, sourceName))
        .execute()
      await transaction
        .delete(gamesTable)
        .where(eq(gamesTable.name, sourceName))
        .execute()
    })
  }
}

export default GamesRepository
