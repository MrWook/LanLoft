import type { MySql2Database } from 'drizzle-orm/mysql2'
import { count, eq, aliasedTable, inArray, sql } from 'drizzle-orm'
import type {
  DownloadsTable,
  DownloadsTableNew,
} from '../schema/independent/downloads'
import downloadsTable from '../schema/independent/downloads'
import filesTable from '../schema/independent/files'
import downloadCategoriesTable from '../schema/independent/downloadCategories'

export interface DownloadFiles {
  fileId: number | null
  imageId: number
  filePath: string | null
  imagePath: string | null
}

const fileAlias = aliasedTable(filesTable, 'file')
const imageAlias = aliasedTable(filesTable, 'image')
class DownloadsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // All downloads, or the ones of the game with that name.
  async findAll(gameName?: string) {
    return await this.db
      .select({
        id: downloadsTable.id,
        name: downloadsTable.name,
        description: downloadsTable.description,
        fileId: downloadsTable.fileId,
        imageId: downloadsTable.imageId,
        url: downloadsTable.url,
        size: downloadsTable.size,
        checksum: downloadsTable.checksum,
        agentFileName: downloadsTable.agentFileName,
        agentFileSize: downloadsTable.agentFileSize,
        fetchCount: downloadsTable.fetchCount,
        categoryId: downloadsTable.categoryId,
        categoryName: downloadCategoriesTable.name,
        categoryPosition: downloadCategoriesTable.position,
        gameName: downloadsTable.gameName,
        isMustHave: downloadsTable.isMustHave,
        filename: fileAlias.name,
        imageName: imageAlias.name,
        filePath: fileAlias.filePath,
        imagePath: imageAlias.filePath,
      })
      .from(downloadsTable)
      .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
      .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
      .leftJoin(
        downloadCategoriesTable,
        eq(downloadsTable.categoryId, downloadCategoriesTable.id),
      )
      .where(
        gameName === undefined
          ? undefined
          : eq(downloadsTable.gameName, gameName),
      )
      .execute()
  }

  // The sign-up approval tells a new user how many downloads they should fetch first.
  async countMustHaves(): Promise<number> {
    const rows = await this.db
      .select({ total: count() })
      .from(downloadsTable)
      .where(eq(downloadsTable.isMustHave, true))
      .execute()
    return rows.at(0)?.total ?? 0
  }

  async findById(id: number) {
    const result = await this.db
      .select({
        id: downloadsTable.id,
        name: downloadsTable.name,
        description: downloadsTable.description,
        fileId: downloadsTable.fileId,
        imageId: downloadsTable.imageId,
        url: downloadsTable.url,
        size: downloadsTable.size,
        checksum: downloadsTable.checksum,
        agentFileName: downloadsTable.agentFileName,
        agentFileSize: downloadsTable.agentFileSize,
        categoryId: downloadsTable.categoryId,
        categoryName: downloadCategoriesTable.name,
        categoryPosition: downloadCategoriesTable.position,
        gameName: downloadsTable.gameName,
        isMustHave: downloadsTable.isMustHave,
        filename: fileAlias.name,
        imageName: imageAlias.name,
        filePath: fileAlias.filePath,
        imagePath: imageAlias.filePath,
      })
      .from(downloadsTable)
      .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
      .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
      .leftJoin(
        downloadCategoriesTable,
        eq(downloadsTable.categoryId, downloadCategoriesTable.id),
      )
      .where(eq(downloadsTable.id, id))
      .execute()

    return result.length ? result[0] : null
  }

  // One statement, so two fetches at the same moment both count
  async countFetch(id: number): Promise<void> {
    await this.db
      .update(downloadsTable)
      .set({ fetchCount: sql`${downloadsTable.fetchCount} + 1` })
      .where(eq(downloadsTable.id, id))
      .execute()
  }

  async findByName(name: string): Promise<DownloadsTable | null> {
    const result = await this.db
      .select()
      .from(downloadsTable)
      .where(eq(downloadsTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: DownloadsTableNew): Promise<DownloadsTable> {
    const result = await this.db
      .insert(downloadsTable)
      .values(data)
      .$returningId()

    return {
      ...result[0],
      ...data,
      description: data.description ?? null,
      fileId: data.fileId ?? null,
      url: data.url ?? null,
      size: data.size ?? null,
      checksum: data.checksum ?? null,
      agentFileName: data.agentFileName ?? null,
      agentFileSize: data.agentFileSize ?? null,
      fetchCount: data.fetchCount ?? 0,
      categoryId: data.categoryId ?? null,
      gameName: data.gameName ?? null,
      isMustHave: data.isMustHave ?? false,
    }
  }

  // Changes the download and returns the files it held before, so the route deletes the ones the edit replaced. Null when
  // the download is gone. The row is locked first, so of two edits at once the second sees the files of the first one
  // and neither deletes a file the other one keeps.
  async edit(
    id: number,
    data: Partial<DownloadsTableNew>,
  ): Promise<DownloadFiles | null> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({
          fileId: downloadsTable.fileId,
          imageId: downloadsTable.imageId,
          filePath: fileAlias.filePath,
          imagePath: imageAlias.filePath,
        })
        .from(downloadsTable)
        .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
        .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
        .where(eq(downloadsTable.id, id))
        .for('update')
        .execute()
      if (!rows.length) {
        return null
      }
      await transaction
        .update(downloadsTable)
        .set(data)
        .where(eq(downloadsTable.id, id))
        .execute()
      return rows[0]
    })
  }

  // Removes the download and its file rows together, the download first, since it references them. It reads the row
  // FOR UPDATE, so an edit that swaps the files meanwhile is waited for and its new files go too. Returns the files
  // the download held, whose paths the caller deletes from disk, or null when the download is gone already.
  async remove(id: number): Promise<DownloadFiles | null> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({
          fileId: downloadsTable.fileId,
          imageId: downloadsTable.imageId,
          filePath: fileAlias.filePath,
          imagePath: imageAlias.filePath,
        })
        .from(downloadsTable)
        .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
        .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
        .where(eq(downloadsTable.id, id))
        .for('update')
        .execute()
      const held = rows.at(0)
      if (!held) {
        return null
      }
      await transaction
        .delete(downloadsTable)
        .where(eq(downloadsTable.id, id))
        .execute()
      const fileIds = [held.fileId, held.imageId].filter(
        (fileId) => fileId !== null,
      )
      await transaction
        .delete(filesTable)
        .where(inArray(filesTable.id, fileIds))
        .execute()
      return held
    })
  }
}

export default DownloadsRepository
