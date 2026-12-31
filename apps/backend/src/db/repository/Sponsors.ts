import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, sql } from 'drizzle-orm'
import type { SponsorBody } from '@repo/shared/src/api/admin/sponsors/sponsorsAdmin.schema'
import type { SponsorEntry } from '@repo/shared/src/api/general/sponsors/listSponsors.schema'
import filesTable from '../schema/independent/files'
import sponsorsTable from '../schema/independent/sponsors'

// The file a sponsor's logo is stored in
export interface SponsorLogo {
  id: number
  filePath: string
}

// What a sponsor's logo is at that moment: null for a sponsor without one
export interface SponsorLogoHolder {
  logo: SponsorLogo | null
}

export type SponsorReorderResult = 'reordered' | 'mismatch'

class SponsorsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // in the order the orga put them in, the id breaks a tie
  async list(): Promise<SponsorEntry[]> {
    return await this.db
      .select({
        id: sponsorsTable.id,
        name: sponsorsTable.name,
        link: sponsorsTable.link,
        logoUrl: filesTable.filePath,
      })
      .from(sponsorsTable)
      .leftJoin(filesTable, eq(filesTable.id, sponsorsTable.logoId))
      .orderBy(asc(sponsorsTable.position), asc(sponsorsTable.id))
      .execute()
  }

  // The link of the sponsor: null for one without a link, undefined for one that doesn't exist
  async findLink(id: number): Promise<string | null | undefined> {
    const rows = await this.db
      .select({ link: sponsorsTable.link })
      .from(sponsorsTable)
      .where(eq(sponsorsTable.id, id))
      .execute()
    return rows.at(0)?.link
  }

  // A new sponsor goes to the end of the list
  async create({ name, link }: SponsorBody): Promise<SponsorEntry> {
    const [{ id }] = await this.db
      .insert(sponsorsTable)
      .values({
        name,
        link,
        position: sql`(SELECT COALESCE(MAX(\`position\`), 0) + 1 FROM (SELECT \`position\` FROM \`sponsors\`) AS \`positions\`)`,
      })
      .$returningId()
    return { id, name, link, logoUrl: null }
  }

  // false when the sponsor doesn't exist
  async edit(id: number, { name, link }: SponsorBody): Promise<boolean> {
    await this.db
      .update(sponsorsTable)
      .set({ name, link })
      .where(eq(sponsorsTable.id, id))
      .execute()
    // an update to the values the row has reports no change, so the row decides, not the update
    const rows = await this.db
      .select({ id: sponsorsTable.id })
      .from(sponsorsTable)
      .where(eq(sponsorsTable.id, id))
      .execute()
    return rows.length > 0
  }

  // The logo the removed sponsor had, to delete its file; null when the sponsor doesn't exist
  async remove(id: number): Promise<SponsorLogoHolder | null> {
    return await this.db.transaction(async (transaction) => {
      const holder = await this.readLogo(transaction, id, true)
      if (!holder) {
        return null
      }
      await transaction
        .delete(sponsorsTable)
        .where(eq(sponsorsTable.id, id))
        .execute()
      return holder
    })
  }

  // The new order has to name every sponsor exactly once: a list that misses or adds one changes nothing, since a
  // sponsor added or removed meanwhile would otherwise end up at a position nobody chose.
  async reorder(ids: number[]): Promise<SponsorReorderResult> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({ id: sponsorsTable.id })
        .from(sponsorsTable)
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
          .update(sponsorsTable)
          .set({ position })
          .where(eq(sponsorsTable.id, id))
          .execute()
      }
      return 'reordered'
    })
  }

  // null when the sponsor doesn't exist
  async findLogo(id: number): Promise<SponsorLogoHolder | null> {
    return await this.readLogo(this.db, id, false)
  }

  // Gives the sponsor the logo (or none with null) and returns the one it replaced, so a change at the same moment
  // can't leave a file behind; null when the sponsor doesn't exist.
  async setLogo(
    id: number,
    fileId: number | null,
  ): Promise<SponsorLogoHolder | null> {
    return await this.db.transaction(async (transaction) => {
      const holder = await this.readLogo(transaction, id, true)
      if (!holder) {
        return null
      }
      await transaction
        .update(sponsorsTable)
        .set({ logoId: fileId })
        .where(eq(sponsorsTable.id, id))
        .execute()
      return holder
    })
  }

  private async readLogo(
    db: Pick<MySql2Database, 'select'>,
    id: number,
    isLocked: boolean,
  ): Promise<SponsorLogoHolder | null> {
    const query = db
      .select({ fileId: filesTable.id, filePath: filesTable.filePath })
      .from(sponsorsTable)
      .leftJoin(filesTable, eq(filesTable.id, sponsorsTable.logoId))
      .where(eq(sponsorsTable.id, id))
    const rows = await (isLocked ? query.for('update') : query).execute()
    if (!rows.length) {
      return null
    }
    const [{ fileId, filePath }] = rows
    const hasLogo = fileId !== null && filePath !== null
    return { logo: hasLogo ? { id: fileId, filePath } : null }
  }
}

export default SponsorsRepository
