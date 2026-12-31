import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, eq, inArray, like, lte, sql, type SQL } from 'drizzle-orm'
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core'
import type { FilesTable, FilesTableNew } from '../schema/independent/files'
import filesTable from '../schema/independent/files'
import downloadsTable from '../schema/independent/downloads'
import sponsorsTable from '../schema/independent/sponsors'
import itemsTable from '../schema/orders/items'
import itemGroupsTable from '../schema/orders/itemGroups'
import helpDeskTicketsTable from '../schema/helpDeskTickets'
import screenPanelsTable from '../schema/screenPanels'
import markupContentTable from '../schema/independent/markupContent'
import gameInformationTable from '../schema/independent/gameInformation'
import feedbackTable from '../schema/independent/feedback'
import timetableTable from '../schema/independent/timetable'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTemplatesTable from '../schema/tournament/tournamentTemplates'
import foodRunsTable from '../schema/foodRuns/foodRuns'
import pollTable from '../schema/poll/poll'
import chatMessagesTable from '../schema/chat/chatMessages'
import escapeLike from '../../helper/escapeLike'

interface TableColumn {
  table: MySqlTable
  column: MySqlColumn
}

// Every column that points at a file row
const FILE_ID_COLUMNS: readonly TableColumn[] = [
  { table: downloadsTable, column: downloadsTable.fileId },
  { table: downloadsTable, column: downloadsTable.imageId },
  { table: sponsorsTable, column: sponsorsTable.logoId },
  { table: itemsTable, column: itemsTable.imageId },
  { table: itemGroupsTable, column: itemGroupsTable.imageId },
  { table: helpDeskTicketsTable, column: helpDeskTicketsTable.imageFileId },
  { table: screenPanelsTable, column: screenPanelsTable.imageFileId },
]

// Every Markdown text, which names an image by its url below /public: the editors with a paste store it there, and a
// link copied from one of them into another text keeps the image just as well, also into a chat message (which shows
// it as a link) or a link column. A column too many costs a scan, one too few a lost image.
const MARKDOWN_COLUMNS: readonly TableColumn[] = [
  { table: markupContentTable, column: markupContentTable.content },
  { table: gameInformationTable, column: gameInformationTable.content },
  { table: feedbackTable, column: feedbackTable.feedback },
  { table: screenPanelsTable, column: screenPanelsTable.markup },
  { table: timetableTable, column: timetableTable.details },
  { table: downloadsTable, column: downloadsTable.description },
  { table: tournamentsTable, column: tournamentsTable.description },
  { table: tournamentsTable, column: tournamentsTable.rules },
  {
    table: tournamentTemplatesTable,
    column: tournamentTemplatesTable.description,
  },
  { table: tournamentTemplatesTable, column: tournamentTemplatesTable.rules },
  { table: foodRunsTable, column: foodRunsTable.description },
  { table: pollTable, column: pollTable.description },
  { table: itemsTable, column: itemsTable.description },
  { table: itemGroupsTable, column: itemGroupsTable.description },
  { table: chatMessagesTable, column: chatMessagesTable.body },
  { table: downloadsTable, column: downloadsTable.url },
  { table: sponsorsTable, column: sponsorsTable.link },
]

class FilesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<FilesTable[]> {
    return await this.db.select().from(filesTable).execute()
  }

  async findById(id: number): Promise<FilesTable | null> {
    const result = await this.db
      .select()
      .from(filesTable)
      .where(eq(filesTable.id, id))
      .execute()
    return result.length ? result[0] : null
  }

  async findByName(name: string): Promise<FilesTable | null> {
    const result = await this.db
      .select()
      .from(filesTable)
      .where(eq(filesTable.name, name))
      .execute()
    return result.length ? result[0] : null
  }

  async create(data: FilesTableNew): Promise<FilesTable> {
    const result = await this.db.insert(filesTable).values(data).$returningId()
    return {
      ...result[0],
      ...data,
    }
  }

  async update(
    id: number,
    data: Partial<FilesTableNew>,
  ): Promise<FilesTable | null> {
    await this.db
      .update(filesTable)
      .set(data)
      .where(eq(filesTable.id, id))
      .execute()
    return await this.findById(id)
  }

  // Marks the rows of the stored paths as possibly named by no text since `at`, the start of their grace period; a later
  // mark starts it again, so a link dropped once more counts from its last drop
  async markUnreferenced(
    filePaths: readonly string[],
    at: Date,
  ): Promise<void> {
    if (filePaths.length === 0) {
      return
    }
    await this.db
      .update(filesTable)
      .set({ unreferencedSince: at })
      .where(inArray(filesTable.filePath, [...filePaths]))
  }

  // The stored paths whose mark is `cutoff` or older
  async findMarkedSince(cutoff: Date): Promise<string[]> {
    const rows = await this.db
      .selectDistinct({ filePath: filesTable.filePath })
      .from(filesTable)
      .where(lte(filesTable.unreferencedSince, cutoff))
    return rows.map((row) => row.filePath)
  }

  // Clears the mark of a path a text names again, but only a mark of `cutoff` or older: a save that dropped the link
  // meanwhile marked it anew, and that grace period has to run
  async clearMark(filePath: string, cutoff: Date): Promise<void> {
    await this.db
      .update(filesTable)
      .set({ unreferencedSince: null })
      .where(
        and(
          eq(filesTable.filePath, filePath),
          lte(filesTable.unreferencedSince, cutoff),
        ),
      )
  }

  // Deletes the rows of a stored path that no file column and no Markdown text names any more, and answers whether it
  // did, so the caller removes the file once that holds. A path without a row is none of ours and stays. A text saved
  // with the link between the check and the delete loses the image; the sweep only checks paths whose mark is past the
  // grace period, so that takes an editor saving a link to an image dropped three days ago in that instant.
  async removeUnreferenced(filePath: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: filesTable.id })
      .from(filesTable)
      .where(eq(filesTable.filePath, filePath))
    const ids = rows.map((row) => row.id)
    if (ids.length === 0) {
      return false
    }
    const isReferenced = await this.isReferenced(filePath, ids)
    if (isReferenced) {
      return false
    }
    await this.db.delete(filesTable).where(inArray(filesTable.id, ids))
    return true
  }

  // Whether a file column names one of the path's rows (ids) or a Markdown text names the path. The storage overview
  // asks it too, so it calls no file unused that the removal of an image would keep.
  async isReferenced(
    filePath: string,
    ids: readonly number[],
  ): Promise<boolean> {
    if (ids.length > 0) {
      for (const { table, column } of FILE_ID_COLUMNS) {
        const isUsed = await this.hasRow(table, inArray(column, ids))
        if (isUsed) {
          return true
        }
      }
    }
    const pattern = `%/public${escapeLike(filePath)}%`
    for (const { table, column } of MARKDOWN_COLUMNS) {
      const isNamed = await this.hasRow(table, like(column, pattern))
      if (isNamed) {
        return true
      }
    }
    return false
  }

  private async hasRow(table: MySqlTable, condition: SQL): Promise<boolean> {
    const rows = await this.db
      .select({ value: sql`1` })
      .from(table)
      .where(condition)
      .limit(1)
    return rows.length > 0
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(filesTable)
      .where(eq(filesTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }
}

export default FilesRepository
