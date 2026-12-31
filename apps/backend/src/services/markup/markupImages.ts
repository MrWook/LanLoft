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
import { isRestoreRunning } from '../backup/restoreLock'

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

// Runs once the text is saved or removed, so a failure leaves the save in place and is only logged. The images are not
// removed at once: an editor still holds them in its undo, and a save after the undo names them again, so they only
// start their grace period, after which removeMarkedMarkupImages takes the ones no text names by then.
export const markUnnamedMarkupImages = async (
  fastify: Pick<FastifyInstance, 'db' | 'log'>,
  paths: Iterable<string>,
  now: Date = new Date(),
): Promise<void> => {
  try {
    await new FilesRepository(fastify.db).markUnreferenced(
      [...new Set(paths)],
      now,
    )
  } catch (error) {
    fastify.log.error(
      { err: error },
      'Could not mark the images a text no longer names',
    )
  }
}

// Removes every image whose mark is at least the grace period old and that no file column or Markdown text names (an
// image another text, another language or the undone save names again stays, and loses its mark). A pasted image that
// was never saved, in a dialog that was cancelled or a tab that was closed, goes the same way, as its upload marks it.
// A restore replaces the tables and the uploads under it, and the server restarts right after it, so the sweep stops
// as soon as one runs instead of removing files by rows of the database that is being replaced.
export const removeMarkedMarkupImages = async (
  fastify: Pick<FastifyInstance, 'db' | 'log' | 'removeFile'>,
  cutoff: Date,
): Promise<void> => {
  if (isRestoreRunning()) {
    return
  }
  const files = new FilesRepository(fastify.db)
  const paths = await files.findMarkedSince(cutoff)
  for (const storedPath of paths) {
    if (isRestoreRunning()) {
      return
    }
    try {
      const isRemoved = await files.removeUnreferenced(storedPath)
      if (isRemoved) {
        await fastify.removeFile(storedPath)
      } else {
        await files.clearMark(storedPath, cutoff)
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
