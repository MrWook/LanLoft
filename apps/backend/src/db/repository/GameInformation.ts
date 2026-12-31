import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, sql } from 'drizzle-orm'
import gameInformationTable, {
  GameInformationTable,
  GameInformationTableNew,
} from '../schema/independent/gameInformation'

export type UpdateContentResult = 'updated' | 'notFound' | 'changed'

class GameInformationRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAllWithoutContentByLanguage(
    language: string,
  ): Promise<Pick<GameInformationTable, 'name' | 'slug' | 'etiId'>[]> {
    return await this.db
      .select({
        name: gameInformationTable.name,
        slug: gameInformationTable.slug,
        etiId: gameInformationTable.etiId,
      })
      .from(gameInformationTable)
      .where(eq(gameInformationTable.language, language))
      // alphabetical, so that a game can be found in the list
      .orderBy(asc(gameInformationTable.name))
      .execute()
  }

  async findBySlugAndLanguage(
    slug: string,
    language: string,
  ): Promise<GameInformationTable | null> {
    const result = await this.db
      .select()
      .from(gameInformationTable)
      .where(
        and(
          eq(gameInformationTable.language, language),
          eq(gameInformationTable.slug, slug),
        ),
      )
      .execute()
    return result.length ? result[0] : null
  }

  async findById(id: number): Promise<GameInformationTable | null> {
    const result = await this.db
      .select()
      .from(gameInformationTable)
      .where(eq(gameInformationTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async remove(slug: string, language: string): Promise<boolean> {
    const result = await this.db
      .delete(gameInformationTable)
      .where(
        and(
          eq(gameInformationTable.language, language),
          eq(gameInformationTable.slug, slug),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  async create(entry: GameInformationTableNew) {
    const result = await this.db
      .insert(gameInformationTable)
      .values(entry)
      .$returningId()
    return result[0]
  }

  async update(id: number, entry: GameInformationTableNew): Promise<boolean> {
    const result = await this.db
      .update(gameInformationTable)
      .set(entry)
      .where(eq(gameInformationTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Saves only over the version the editor loaded, so a second editor's save in the meantime is not overwritten by a
  // text that lacks it. The connection counts the matched rows, so a save without a change still finds the entry; a
  // miss is told apart by looking the entry up.
  async updateContent(
    id: number,
    content: string,
    expectedVersion: number,
  ): Promise<UpdateContentResult> {
    const result = await this.db
      .update(gameInformationTable)
      .set({ content, version: sql`${gameInformationTable.version} + 1` })
      .where(
        and(
          eq(gameInformationTable.id, id),
          eq(gameInformationTable.version, expectedVersion),
        ),
      )
      .execute()
    if (result[0].affectedRows > 0) {
      return 'updated'
    }
    const current = await this.findById(id)
    return current ? 'changed' : 'notFound'
  }
}

export default GameInformationRepository
