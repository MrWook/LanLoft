import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, sql } from 'drizzle-orm'
import markupContentTable, {
  MarkupContentTable,
  MarkupContentTableNew,
} from '../schema/independent/markupContent'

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
        set: { content: sql`CONCAT(content, ${text})` },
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

  // False when the entry is gone. The connection counts the matched rows, so a save without a change still finds it.
  async update(id: number, listEntry: MarkupContentTableNew): Promise<boolean> {
    const result = await this.db
      .update(markupContentTable)
      .set(listEntry)
      .where(eq(markupContentTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default MarkupContentRepository
