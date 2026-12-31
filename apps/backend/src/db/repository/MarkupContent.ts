import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, sql } from 'drizzle-orm'
import markupContentTable, {
  MarkupContentTable,
  MarkupContentTableNew,
} from '../schema/independent/markupContent'

export type UpdateResult = 'updated' | 'notFound' | 'changed'

class MarkupContentRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findById(id: number): Promise<MarkupContentTable | null> {
    const result = await this.db
      .select()
      .from(markupContentTable)
      .where(eq(markupContentTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findByNameAndLanguage(
    name: string,
    language: string,
  ): Promise<MarkupContentTable | null> {
    const result = await this.db
      .select()
      .from(markupContentTable)
      .where(
        and(
          eq(markupContentTable.name, name),
          eq(markupContentTable.language, language),
        ),
      )
      .execute()
    return result.length ? result[0] : null
  }

  // One statement decides between creating the page and appending, so two appends at the same time both land.
  async append(
    name: string,
    language: string,
    text: string,
    initialContent: string,
  ): Promise<void> {
    await this.db
      .insert(markupContentTable)
      .values({ name, language, content: initialContent + text })
      .onDuplicateKeyUpdate({
        set: {
          content: sql`CONCAT(content, ${text})`,
          version: sql`${markupContentTable.version} + 1`,
        },
      })
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(markupContentTable)
      .where(eq(markupContentTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async create(listEntry: MarkupContentTableNew) {
    const result = await this.db
      .insert(markupContentTable)
      .values(listEntry)
      .$returningId()

    return result[0]
  }

  // Saves only over the version the editor loaded, so a question that the help desk appended meanwhile is not
  // overwritten by a text that lacks it. The connection counts the matched rows, so a save without a change still
  // finds the entry; a miss is told apart by looking the entry up.
  async update(
    id: number,
    listEntry: Pick<MarkupContentTableNew, 'name' | 'language' | 'content'>,
    expectedVersion: number,
  ): Promise<UpdateResult> {
    const result = await this.db
      .update(markupContentTable)
      .set({ ...listEntry, version: sql`${markupContentTable.version} + 1` })
      .where(
        and(
          eq(markupContentTable.id, id),
          eq(markupContentTable.version, expectedVersion),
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

export default MarkupContentRepository
