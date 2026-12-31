import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, max } from 'drizzle-orm'
import type { Language } from '@repo/shared/src/api/language.schema'
import helpDeskRepliesTable, {
  type HelpDeskRepliesTable,
} from '../schema/independent/helpDeskReplies'

export type HelpDeskReplyInput = Pick<
  HelpDeskRepliesTable,
  'language' | 'title' | 'text'
>

class HelpDeskRepliesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // In the order the orga put them in, the id breaks a tie.
  async findByLanguage(language: Language): Promise<HelpDeskRepliesTable[]> {
    return await this.db
      .select()
      .from(helpDeskRepliesTable)
      .where(eq(helpDeskRepliesTable.language, language))
      .orderBy(asc(helpDeskRepliesTable.position), asc(helpDeskRepliesTable.id))
      .execute()
  }

  // A new answer goes to the end of its language.
  async create(input: HelpDeskReplyInput): Promise<HelpDeskRepliesTable> {
    return await this.db.transaction(async (transaction) => {
      // The language's rows are locked, so two creates at once don't take the same position.
      await transaction
        .select({ id: helpDeskRepliesTable.id })
        .from(helpDeskRepliesTable)
        .where(eq(helpDeskRepliesTable.language, input.language))
        .for('update')
        .execute()
      const lastRows = await transaction
        .select({ position: max(helpDeskRepliesTable.position) })
        .from(helpDeskRepliesTable)
        .where(eq(helpDeskRepliesTable.language, input.language))
        .execute()
      const position = (lastRows.at(0)?.position ?? -1) + 1
      const result = await transaction
        .insert(helpDeskRepliesTable)
        .values({ ...input, position })
        .execute()
      return { ...input, position, id: result[0].insertId }
    })
  }

  // The language stays, as the order is kept per language.
  async update(
    id: number,
    input: Pick<HelpDeskReplyInput, 'title' | 'text'>,
  ): Promise<boolean> {
    const result = await this.db
      .update(helpDeskRepliesTable)
      .set({ title: input.title, text: input.text })
      .where(eq(helpDeskRepliesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(helpDeskRepliesTable)
      .where(eq(helpDeskRepliesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // False when ids is not exactly the set of answers of the language, the other language is never touched.
  async reorder(language: Language, ids: readonly number[]): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: helpDeskRepliesTable.id })
        .from(helpDeskRepliesTable)
        .where(eq(helpDeskRepliesTable.language, language))
        .for('update')
        .execute()
      const existing = new Set(rows.map(({ id }) => id))
      const isSameSet =
        ids.length === existing.size &&
        new Set(ids).size === ids.length &&
        ids.every((id) => existing.has(id))
      if (!isSameSet) {
        return false
      }
      for (const [position, id] of ids.entries()) {
        await transaction
          .update(helpDeskRepliesTable)
          .set({ position })
          .where(
            and(
              eq(helpDeskRepliesTable.id, id),
              eq(helpDeskRepliesTable.language, language),
            ),
          )
          .execute()
      }
      return true
    })
  }
}

export default HelpDeskRepliesRepository
