import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, and, isNull, isNotNull } from 'drizzle-orm'
import gamesTable, {
  GamesTable,
  GamesTableNew,
} from '../schema/independent/games'

class GamesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<GamesTable[]> {
    const result = await this.db.select().from(gamesTable).execute()
    return result
  }

  async findByName(name: string): Promise<GamesTable | undefined> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.name, name))
      .execute()
    return result[0]
  }

  async findByEtiId(etiId: string): Promise<GamesTable | undefined> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.etiId, etiId))
      .execute()
    return result[0]
  }

  async findByGamedigId(gamedigId: string): Promise<GamesTable | undefined> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(eq(gamesTable.gamedigId, gamedigId))
      .execute()
    return result[0]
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

  async remove(name: string): Promise<void> {
    await this.db.delete(gamesTable).where(eq(gamesTable.name, name)).execute()
  }

  async exists(name: string): Promise<boolean> {
    const result = await this.db
      .select({ name: gamesTable.name })
      .from(gamesTable)
      .where(eq(gamesTable.name, name))
      .limit(1)
      .execute()
    return result.length > 0
  }

  async existsByEtiId(etiId: string): Promise<boolean> {
    const result = await this.db
      .select({ name: gamesTable.name })
      .from(gamesTable)
      .where(eq(gamesTable.etiId, etiId))
      .limit(1)
      .execute()
    return result.length > 0
  }

  async existsByGamedigId(gamedigId: string): Promise<boolean> {
    const result = await this.db
      .select({ name: gamesTable.name })
      .from(gamesTable)
      .where(eq(gamesTable.gamedigId, gamedigId))
      .limit(1)
      .execute()
    return result.length > 0
  }

  async addMany(data: GamesTableNew[]): Promise<void> {
    if (data.length === 0) return
    await this.db.insert(gamesTable).values(data).execute()
  }

  // Moves the merged ids onto the target and removes the source in one
  // transaction, so a failure cannot leave both games with the same ids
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
        .delete(gamesTable)
        .where(eq(gamesTable.name, sourceName))
        .execute()
    })
  }

  async findWithOnlyGamedigId(): Promise<GamesTable[]> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(and(isNotNull(gamesTable.gamedigId), isNull(gamesTable.etiId)))
      .execute()
    return result
  }

  async findWithOnlyEtiId(): Promise<GamesTable[]> {
    const result = await this.db
      .select()
      .from(gamesTable)
      .where(and(isNull(gamesTable.gamedigId), isNotNull(gamesTable.etiId)))
      .execute()
    return result
  }
}

export default GamesRepository
