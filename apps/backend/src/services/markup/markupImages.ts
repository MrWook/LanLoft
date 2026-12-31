import type { FastifyInstance } from 'fastify'
import type { MySql2Database } from 'drizzle-orm/mysql2'
import { like } from 'drizzle-orm'
import type { MySqlColumn, MySqlTable } from 'drizzle-orm/mysql-core'
import FilesRepository from '../../db/repository/Files'
import feedbackTable from '../../db/schema/independent/feedback'
import screenPanelsTable from '../../db/schema/screenPanels'
import timetableTable from '../../db/schema/independent/timetable'
import tournamentsTable from '../../db/schema/tournament/tournaments'
import foodRunsTable from '../../db/schema/foodRuns/foodRuns'
import pollTable from '../../db/schema/poll/poll'

// A pasted image sits in the text as its url below /public, `/public/images/<name>` (older ones `/public/files/<name>`),
// which the renderer puts the API url in front of. The stored path is that url without /public.
const IMAGE_URL = /\/public(\/(?:images|files)\/[^\s()"'<>[\]?#]+)/g

export const findMarkupImagePaths = (
  text: string | null | undefined,
): Set<string> =>
  new Set(Array.from(text?.matchAll(IMAGE_URL) ?? [], (match) => match[1]))

// The stored paths of the images the old text named and the new one no longer does
export const findDroppedImagePaths = (
  before: string | null | undefined,
  after: string | null | undefined,
): string[] => {
  const kept = findMarkupImagePaths(after)
  return [...findMarkupImagePaths(before)].filter((path) => !kept.has(path))
}

// Runs once the text is saved or removed, so it sees the committed texts: an image another text still names (another
// language of the page, a game text) stays, any other loses its file row and its file. The save already holds, so a
// failure is only logged and leaves an orphan behind.
export const removeUnusedMarkupImages = async (
  fastify: Pick<FastifyInstance, 'db' | 'log' | 'removeFile'>,
  paths: Iterable<string>,
): Promise<void> => {
  const files = new FilesRepository(fastify.db)
  for (const storedPath of new Set(paths)) {
    try {
      const isRemoved = await files.removeUnreferenced(storedPath)
      if (isRemoved) {
        await fastify.removeFile(storedPath)
      }
    } catch (error) {
      fastify.log.error(
        { err: error, storedPath },
        'Could not remove an image no text names any more',
      )
    }
  }
}

// The Markdown texts the archive wipes with the party
const PARTY_TEXTS: readonly { table: MySqlTable; column: MySqlColumn }[] = [
  { table: feedbackTable, column: feedbackTable.feedback },
  { table: screenPanelsTable, column: screenPanelsTable.markup },
  { table: timetableTable, column: timetableTable.details },
  { table: tournamentsTable, column: tournamentsTable.description },
  { table: tournamentsTable, column: tournamentsTable.rules },
  { table: foodRunsTable, column: foodRunsTable.description },
  { table: pollTable, column: pollTable.description },
]

// The images the texts of the party name, read before the archive wipes them, so their files can go once it committed
// (the timetable the next party takes over names its images again, so those stay)
export const findPartyTextImagePaths = async (
  db: MySql2Database,
): Promise<string[]> => {
  const paths = new Set<string>()
  for (const { table, column } of PARTY_TEXTS) {
    const rows = await db
      .select({ text: column })
      .from(table)
      .where(like(column, '%/public/%'))
    for (const row of rows) {
      const text = typeof row.text === 'string' ? row.text : null
      for (const storedPath of findMarkupImagePaths(text)) {
        paths.add(storedPath)
      }
    }
  }
  return [...paths]
}
