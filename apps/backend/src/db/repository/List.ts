import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, sql } from 'drizzle-orm'
import listsTable, {
  ListsTable,
  ListsTableNew,
  ListTypes,
} from '../schema/independent/list'
import retryOnDeadlock from '../retryOnDeadlock'

export type ListReorderResult = 'reordered' | 'mismatch'

class ListsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<ListsTable[]> {
    return await this.db.select().from(listsTable).execute()
  }

  // In the order the orga put them in, the id breaks a tie.
  async find(language: string, type: ListTypes): Promise<ListsTable[]> {
    return await this.db
      .select()
      .from(listsTable)
      .where(and(eq(listsTable.language, language), eq(listsTable.type, type)))
      .orderBy(asc(listsTable.position), asc(listsTable.id))
      .execute()
  }

  async findById(id: number): Promise<ListsTable | null> {
    const result = await this.db
      .select()
      .from(listsTable)
      .where(eq(listsTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(listsTable)
      .where(eq(listsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // A new entry goes to the end of the list.
  async create(listEntry: Omit<ListsTableNew, 'position'>) {
    const result = await retryOnDeadlock(() =>
      this.db
        .insert(listsTable)
        .values({
          ...listEntry,
          position: sql`(SELECT COALESCE(MAX(\`position\`), 0) + 1 FROM (SELECT \`position\` FROM \`lists\`) AS \`positions\`)`,
        })
        .$returningId(),
    )
    return result[0]
  }

  // The new order has to name every entry of the language and type exactly once: a list that misses or adds one changes
  // nothing, since an entry added or removed meanwhile would otherwise end up at a position nobody chose.
  async reorder(
    language: string,
    type: ListTypes,
    ids: readonly number[],
  ): Promise<ListReorderResult> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: listsTable.id })
        .from(listsTable)
        .where(
          and(eq(listsTable.language, language), eq(listsTable.type, type)),
        )
        .for('update')
        .execute()
      const existing = new Set(rows.map(({ id }) => id))
      const isSameSet =
        ids.length === existing.size &&
        new Set(ids).size === ids.length &&
        ids.every((id) => existing.has(id))
      if (!isSameSet) {
        return 'mismatch'
      }
      for (const [position, id] of ids.entries()) {
        await transaction
          .update(listsTable)
          .set({ position })
          .where(eq(listsTable.id, id))
          .execute()
      }
      return 'reordered'
    })
  }

  async update(id: number, listEntry: ListsTableNew): Promise<boolean> {
    const result = await this.db
      .update(listsTable)
      .set(listEntry)
      .where(eq(listsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default ListsRepository
