import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq } from 'drizzle-orm'
import homeLayoutsTable from '../schema/homeLayouts'
import {
  HOME_SECTIONS,
  isHomeSection,
  type HomeSection,
} from '@repo/shared/src/api/admin/settings/settingsTypes'
import {
  completeOrder,
  type HomeLayout,
} from '@repo/shared/src/homeSections/resolveHomeSections'

// A name that is unknown (a section that was removed) or doubled is dropped.
const splitSections = (value: string): HomeSection[] => [
  ...new Set(
    value
      .split(',')
      .map((name) => name.trim())
      .filter(isHomeSection),
  ),
]

class HomeLayoutsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Without a row the player follows the default order and hides nothing.
  async find(userId: number): Promise<HomeLayout> {
    const rows = await this.db
      .select()
      .from(homeLayoutsTable)
      .where(eq(homeLayoutsTable.userId, userId))
      .execute()
    const row = rows.at(0)
    if (!row) {
      return { order: null, hiddenSections: [] }
    }
    return {
      // a section added since the row was stored lands next to its neighbour
      order:
        row.sectionOrder === null
          ? null
          : completeOrder(splitSections(row.sectionOrder), HOME_SECTIONS),
      hiddenSections: splitSections(row.hiddenSections),
    }
  }

  // The layout that is stored; a layout that follows the default and hides nothing deletes the row.
  async save(userId: number, layout: HomeLayout): Promise<HomeLayout> {
    if (layout.order === null && layout.hiddenSections.length === 0) {
      await this.db
        .delete(homeLayoutsTable)
        .where(eq(homeLayoutsTable.userId, userId))
        .execute()
      return await this.find(userId)
    }
    const values = {
      sectionOrder: layout.order === null ? null : layout.order.join(','),
      hiddenSections: layout.hiddenSections.join(','),
    }
    await this.db
      .insert(homeLayoutsTable)
      .values({ userId, ...values })
      .onDuplicateKeyUpdate({ set: values })
      .execute()
    return await this.find(userId)
  }
}

export default HomeLayoutsRepository
