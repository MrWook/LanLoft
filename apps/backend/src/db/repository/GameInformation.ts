import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq } from 'drizzle-orm'
import gameInformationTable, {
  GameInformationTable,
  GameInformationTableNew,
} from '../schema/independent/gameInformation'

class GameInformationRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAllWithoutContentByLanguage(
    language: string,
  ): Promise<Pick<GameInformationTable, 'name' | 'slug'>[]> {
    return await this.db
      .select({
        name: gameInformationTable.name,
        slug: gameInformationTable.slug,
      })
      .from(gameInformationTable)
      .where(eq(gameInformationTable.language, language))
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

  async update(id: number, entry: GameInformationTableNew) {
    await this.db
      .update(gameInformationTable)
      .set(entry)
      .where(eq(gameInformationTable.id, id))
  }

  async rename(id: number, name: string, slug: string) {
    await this.db
      .update(gameInformationTable)
      .set({ name, slug })
      .where(eq(gameInformationTable.id, id))
  }

  async updateContent(id: number, content: string) {
    await this.db
      .update(gameInformationTable)
      .set({ content })
      .where(eq(gameInformationTable.id, id))
  }
}

export default GameInformationRepository
