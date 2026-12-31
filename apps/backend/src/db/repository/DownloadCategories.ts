import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, max } from 'drizzle-orm'
import type { DownloadCategory } from '@repo/shared/src/api/admin/downloadCategories/downloadCategories.schema'
import downloadCategoriesTable from '../schema/independent/downloadCategories'

class DownloadCategoriesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // In the order the staff put them in, the id breaks a tie.
  async findAll(): Promise<DownloadCategory[]> {
    return await this.db
      .select()
      .from(downloadCategoriesTable)
      .orderBy(
        asc(downloadCategoriesTable.position),
        asc(downloadCategoriesTable.id),
      )
      .execute()
  }

  async exists(id: number): Promise<boolean> {
    const rows = await this.db
      .select({ id: downloadCategoriesTable.id })
      .from(downloadCategoriesTable)
      .where(eq(downloadCategoriesTable.id, id))
      .execute()
    return rows.length > 0
  }

  // A new category goes to the end.
  async create(name: string): Promise<DownloadCategory> {
    return await this.db.transaction(async (transaction) => {
      // The rows are locked, so two creates at once don't take the same position.
      await transaction
        .select({ id: downloadCategoriesTable.id })
        .from(downloadCategoriesTable)
        .for('update')
        .execute()
      const lastRows = await transaction
        .select({ position: max(downloadCategoriesTable.position) })
        .from(downloadCategoriesTable)
        .execute()
      const position = (lastRows.at(0)?.position ?? -1) + 1
      const result = await transaction
        .insert(downloadCategoriesTable)
        .values({ name, position })
        .execute()
      return { id: result[0].insertId, name, position }
    })
  }

  async rename(id: number, name: string): Promise<boolean> {
    const result = await this.db
      .update(downloadCategoriesTable)
      .set({ name })
      .where(eq(downloadCategoriesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // The downloads of the category keep no category: the foreign key sets it to null.
  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(downloadCategoriesTable)
      .where(eq(downloadCategoriesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // False when ids is not exactly the set of categories.
  async reorder(ids: readonly number[]): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: downloadCategoriesTable.id })
        .from(downloadCategoriesTable)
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
          .update(downloadCategoriesTable)
          .set({ position })
          .where(eq(downloadCategoriesTable.id, id))
          .execute()
      }
      return true
    })
  }
}

export default DownloadCategoriesRepository
