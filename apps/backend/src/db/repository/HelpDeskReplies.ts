import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, max } from 'drizzle-orm'
import type { Language } from '@repo/shared/src/api/language.schema'
import helpDeskRepliesTable, {
  type HelpDeskRepliesTable,
} from '../schema/independent/helpDeskReplies'
import locksTable, { HELP_DESK_REPLIES_LOCK } from '../schema/independent/locks'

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

  // A new answer goes to the end of its language. Without a row of the language, a locking read of its rows would only
  // lock the gap where they go: two creates at once both get that gap lock (they don't conflict), and each insert then
  // waits for the other's, so MariaDB rolls one back as a deadlock. Every create locks the row of the lock table first
  // instead, which always exists, so the creates run one after the other; the language's rows stay locked too, so a
  // reorder finishes first. Read committed lets the position see the answer the create before just committed.
  async create(input: HelpDeskReplyInput): Promise<HelpDeskRepliesTable> {
    return await this.db.transaction(
      async (transaction) => {
        await transaction
          .select({ name: locksTable.name })
          .from(locksTable)
          .where(eq(locksTable.name, HELP_DESK_REPLIES_LOCK))
          .for('update')
          .execute()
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
      },
      { isolationLevel: 'read committed' },
    )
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
