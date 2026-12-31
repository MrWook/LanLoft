import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { updateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import type {
  GamesTable,
  GamesTableNew,
} from '../../../db/schema/independent/games'
import { games as gamedigGameList } from 'gamedig'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import ensureError from '../../../helper/ensureError'
import GamesRepository from '../../../db/repository/Games'

// the games gamedig can query, from the installed version the game server poll uses as well
type GamedigGames = typeof gamedigGameList

const ETI_DATABASE_URL =
  'https://github.com/eti-lan/LANPage/raw/refs/heads/master/db/game.db'
const ETI_DOWNLOAD_TIMEOUT_MS = 30_000

interface EtiGame {
  gameId: string
  gameName: string
}

// the sqlite database the ETI LANPage project publishes
export const fetchEtiGames = async (): Promise<EtiGame[]> => {
  // a stalled download would keep the admin's request open until the client gives up
  const response = await fetch(ETI_DATABASE_URL, {
    signal: AbortSignal.timeout(ETI_DOWNLOAD_TIMEOUT_MS),
  })
  if (!response.ok) {
    throw new Error(
      `The ETI game database answered with ${response.status} ${response.statusText}`.trim(),
    )
  }
  const database = Buffer.from(await response.arrayBuffer())

  // a folder of its own per update, so two updates at once don't write the same file
  const directory = await mkdtemp(path.join(os.tmpdir(), 'lanloft-eti-'))
  try {
    const databasePath = path.join(directory, 'game.db')
    await writeFile(databasePath, database)
    // node:sqlite only reads synchronously, which holds the event loop for the read of one table of a few thousand
    // rows, a few milliseconds, on an admin route that runs once per party; not worth a worker thread
    const db = new DatabaseSync(databasePath, { readOnly: true })
    try {
      return db
        .prepare('SELECT game_id AS gameId, game_title AS gameName FROM games')
        .all() as unknown as EtiGame[]
    } finally {
      db.close()
    }
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

// The length of the varchar(191) columns games.name, games.etiId and games.gamedigId
const GAMES_COLUMN_MAX_LENGTH = 191

// The column counts characters, not UTF-16 units, so a pair of surrogates isn't split. The trailing spaces a cut leaves
// go, as the collation ignores them anyway
const toStoredName = (name: string) =>
  Array.from(name).slice(0, GAMES_COLUMN_MAX_LENGTH).join('').trimEnd()

// An id can't be cut, it would no longer be the one the ETI client or gamedig reports
const fitsIdColumn = (id: string) =>
  Array.from(id).length <= GAMES_COLUMN_MAX_LENGTH

// The name is the primary key, and the collation compares it without case, accents or trailing spaces
const toNameKey = (name: string) =>
  name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trimEnd()

// Decides which external games are new. A gamedig game is merged with the
// first ETI game that has the same name or id, games with a known id are
// skipped. Ids are compared lower cased, like the database compares them.
// A game whose name is taken, by a known game or one inserted before it, is
// skipped as well, since a single clash would fail the whole insert. An ETI id
// goes into one game only, since the playing and server lists join the games
// by their ids and would show a row once for every game holding it.
// A name is cut to its column before the matching, so a name too long can't
// fail the insert, and a game whose id is too long for its column is skipped.
export const matchGames = (
  gamedigGames: GamedigGames,
  externalEtiGames: EtiGame[],
  existingGames: GamesTable[],
) => {
  const etiGames = externalEtiGames
    .filter((game) => fitsIdColumn(game.gameId))
    .map((game) => ({ ...game, gameName: toStoredName(game.gameName) }))
  const toIdSet = (ids: (string | null)[]) =>
    new Set(ids.flatMap((id) => (id === null ? [] : [id.toLowerCase()])))
  const existingGamedigIds = toIdSet(
    existingGames.map((game) => game.gamedigId),
  )
  const existingEtiIds = toIdSet(existingGames.map((game) => game.etiId))
  const takenNames = new Set(existingGames.map((game) => toNameKey(game.name)))

  const firstEtiIndexBy = (key: (game: EtiGame) => string) => {
    const indexes = new Map<string, number>()
    etiGames.forEach((game, index) => {
      const value = key(game).toLowerCase()
      if (!indexes.has(value)) {
        indexes.set(value, index)
      }
    })
    return indexes
  }
  const etiIndexByName = firstEtiIndexBy((game) => game.gameName)
  const etiIndexById = firstEtiIndexBy((game) => game.gameId)
  const findMatchingEtiGame = (gamedigId: string, name: string) => {
    const indexes = [
      etiIndexByName.get(name.toLowerCase()),
      etiIndexById.get(gamedigId.toLowerCase()),
    ].filter((index) => index !== undefined)
    return indexes.length > 0 ? etiGames[Math.min(...indexes)] : undefined
  }

  const gamesToInsert: GamesTableNew[] = []
  const takenEtiIds = new Set(existingEtiIds)
  const mergedEtiGames = new Set<EtiGame>()
  let skipped = externalEtiGames.length - etiGames.length
  let mergedEntries = 0

  Object.entries(gamedigGames).forEach(([gamedigId, gameData]) => {
    if (
      !fitsIdColumn(gamedigId) ||
      existingGamedigIds.has(gamedigId.toLowerCase())
    ) {
      skipped += 1
      return
    }

    const name = toStoredName(gameData.name)
    const foundEtiGame = findMatchingEtiGame(gamedigId, name)
    if (foundEtiGame && existingEtiIds.has(foundEtiGame.gameId.toLowerCase())) {
      skipped += 1
      return
    }
    // the matching ETI game stays unmerged, so the ETI loop decides about it on its own
    if (takenNames.has(toNameKey(name))) {
      skipped += 1
      return
    }
    // A second gamedig game matching the same ETI game, one by its name and
    // one by its id, comes in without it, so the ETI id stays with one game.
    const matchingEtiGame =
      foundEtiGame && !takenEtiIds.has(foundEtiGame.gameId.toLowerCase())
        ? foundEtiGame
        : undefined
    if (matchingEtiGame) {
      mergedEntries += 1
      mergedEtiGames.add(matchingEtiGame)
      takenEtiIds.add(matchingEtiGame.gameId.toLowerCase())
    }

    takenNames.add(toNameKey(name))
    gamesToInsert.push({
      name,
      gamedigId,
      etiId: matchingEtiGame?.gameId ?? null,
    })
  })

  etiGames.forEach((etiGame) => {
    if (mergedEtiGames.has(etiGame)) return

    if (
      takenEtiIds.has(etiGame.gameId.toLowerCase()) ||
      takenNames.has(toNameKey(etiGame.gameName))
    ) {
      skipped += 1
      return
    }

    takenEtiIds.add(etiGame.gameId.toLowerCase())
    takenNames.add(toNameKey(etiGame.gameName))
    gamesToInsert.push({
      name: etiGame.gameName,
      gamedigId: null,
      etiId: etiGame.gameId,
    })
  })

  return { gamesToInsert, skipped, mergedEntries }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Update games data from external sources',
    tags: ['Games'],
    response: {
      200: updateGamesDataResponseSchema,
      500: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/update-data',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'gamesUpdateData',
        // the played games only list the players of games that are known by their ETI id
        liveUpdateTopics: [LiveUpdateTopic.PLAYING],
      },
    },
    async () => {
      const gamesRepository = new GamesRepository(fastify.db)

      try {
        const etiGames = await fetchEtiGames()
        const existingGames = await gamesRepository.findAll()

        const { gamesToInsert, skipped, mergedEntries } = matchGames(
          gamedigGameList,
          etiGames,
          existingGames,
        )
        if (gamesToInsert.length > 0) {
          await gamesRepository.addMany(gamesToInsert)
        }

        return {
          imported: gamesToInsert.length,
          skipped,
          errors: [],
          summary: {
            gamedigEntries: Object.keys(gamedigGameList).length,
            etiEntries: etiGames.length,
            mergedEntries,
          },
        }
      } catch (unknownError) {
        const error = ensureError(unknownError)
        return {
          imported: 0,
          skipped: 0,
          errors: [
            `Failed to fetch or process external data: ${error.message}`,
          ],
          summary: { gamedigEntries: 0, etiEntries: 0, mergedEntries: 0 },
        }
      }
    },
  )
}

export default routes
