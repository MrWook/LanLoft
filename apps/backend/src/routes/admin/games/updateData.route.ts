import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { updateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import type {
  GamesTable,
  GamesTableNew,
} from '../../../db/schema/independent/games'
import sqlite3 from 'sqlite3'
import { writeFileSync, rmSync } from 'fs'
import ensureError from '../../../helper/ensureError'
import GamesRepository from '../../../db/repository/Games'

// Types for external data sources
type GamedigGames = Record<
  string,
  {
    name: string
    release_year: number
    options: { port: number; port_query: number; protocol: string }
  }
>

const parseGamedigGames = (code: string) => {
  // Remove comments
  let objectCode = code
    .replace(/\/\/.*$/gm, '')
    .replace(/\/\*[\s\S]*?\*\//g, '')

  // Remove functions (replace function definitions with null)
  objectCode = objectCode
    .replace(/:[ \t]*function\s*\([^)]*\)\s*\{[\s\S]*?}/g, ': null')
    .replace(/:[ \t]*\([^)]*\)\s*=>\s*\{[\s\S]*?}/g, ': null')
    .replace(/:[ \t]*\([^)]*\)\s*=>\s*[^{][^\n,]*/g, ': null')

  // add double qoutes
  objectCode = objectCode
    .replace('export const games =', '')
    .replace(/(^\s*)([a-zA-Z0-9_]+):\s*/gm, '$1"$2": ')
    .split('\n')
    .map((line) => {
      if (line.endsWith('",')) {
        return line
      }
      return line.replace(/'(.*)'/, '"$1"')
    })
    .join('\n')

  return JSON.parse(objectCode) as GamedigGames
}

const fetchGamedigGames = async () => {
  const response = await fetch(
    'https://raw.githubusercontent.com/gamedig/node-gamedig/master/lib/games.js',
  )
  return parseGamedigGames(await response.text())
}

interface EtiGame {
  gameId: string
  gameName: string
}

export const fetchEtiGames = async () => {
  const sqliteFilePath = './game.db'

  const res = await fetch(
    'https://github.com/eti-lan/LANPage/raw/refs/heads/master/db/game.db',
  )
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(sqliteFilePath, buf)

  return new Promise<EtiGame[]>((resolve, reject) => {
    const db = new sqlite3.Database(sqliteFilePath, (openErr) => {
      if (openErr) {
        rmSync(sqliteFilePath)
        reject(openErr)
      }
    })

    db.all(
      'SELECT game_id AS gameId, game_title AS gameName FROM games',
      (err, rows) => {
        rmSync(sqliteFilePath)
        if (err) {
          reject(err)
        } else {
          resolve(rows as EtiGame[])
        }
      },
    )
  })
}

// Decides which external games are new. A gamedig game is merged with the
// first ETI game that has the same name or id, games with a known id are
// skipped. Ids are compared lower cased, like the database compares them.
export const matchGames = (
  gamedigGames: GamedigGames,
  etiGames: EtiGame[],
  existingGames: GamesTable[],
) => {
  const toIdSet = (ids: (string | null)[]) =>
    new Set(ids.flatMap((id) => (id === null ? [] : [id.toLowerCase()])))
  const existingGamedigIds = toIdSet(
    existingGames.map((game) => game.gamedigId),
  )
  const existingEtiIds = toIdSet(existingGames.map((game) => game.etiId))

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
  const mergedEtiIds = new Set<string>()
  let skipped = 0
  let mergedEntries = 0

  Object.entries(gamedigGames).forEach(([gamedigId, gameData]) => {
    if (existingGamedigIds.has(gamedigId.toLowerCase())) {
      skipped += 1
      return
    }

    const matchingEtiGame = findMatchingEtiGame(gamedigId, gameData.name)
    if (matchingEtiGame) {
      if (existingEtiIds.has(matchingEtiGame.gameId.toLowerCase())) {
        skipped += 1
        return
      }
      mergedEntries += 1
      mergedEtiIds.add(matchingEtiGame.gameId)
    }

    gamesToInsert.push({
      name: gameData.name,
      gamedigId,
      etiId: matchingEtiGame?.gameId ?? null,
    })
  })

  etiGames.forEach((etiGame) => {
    if (mergedEtiIds.has(etiGame.gameId)) return

    if (existingEtiIds.has(etiGame.gameId.toLowerCase())) {
      skipped += 1
      return
    }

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
        const gamedigGames = await fetchGamedigGames()
        const etiGames = await fetchEtiGames()
        const existingGames = await gamesRepository.findAll()

        const { gamesToInsert, skipped, mergedEntries } = matchGames(
          gamedigGames,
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
            gamedigEntries: Object.keys(gamedigGames).length,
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
