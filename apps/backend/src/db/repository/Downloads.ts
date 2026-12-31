import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, aliasedTable } from 'drizzle-orm'
import type {
  DownloadsTable,
  DownloadsTableNew,
} from '../schema/independent/downloads'
import downloadsTable from '../schema/independent/downloads'
import filesTable from '../schema/independent/files'

const fileAlias = aliasedTable(filesTable, 'file')
const imageAlias = aliasedTable(filesTable, 'image')
class DownloadsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll() {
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
        filename: fileAlias.name,
        imageName: imageAlias.name,
        filePath: fileAlias.filePath,
        imagePath: imageAlias.filePath,
      })
      .from(downloadsTable)
      .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
      .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
      .execute()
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
        filename: fileAlias.name,
        imageName: imageAlias.name,
        filePath: fileAlias.filePath,
        imagePath: imageAlias.filePath,
      })
      .from(downloadsTable)
      .leftJoin(fileAlias, eq(downloadsTable.fileId, fileAlias.id))
      .leftJoin(imageAlias, eq(downloadsTable.imageId, imageAlias.id))
      .where(eq(downloadsTable.id, id))
      .execute()

    return result.length ? result[0] : null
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
    }
  }

  async update(
    id: number,
    data: Partial<DownloadsTableNew>,
  ): Promise<DownloadsTable | null> {
    await this.db
      .update(downloadsTable)
      .set(data)
      .where(eq(downloadsTable.id, id))
      .execute()
    return await this.findById(id)
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(downloadsTable)
      .where(eq(downloadsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default DownloadsRepository
