import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { updateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import type { GamesTableNew } from '../../../db/schema/independent/games'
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

export const fetchEtiGames = async () => {
  const sqliteFilePath = './game.db'

  const res = await fetch(
    'https://github.com/eti-lan/LANPage/raw/refs/heads/master/db/game.db',
  )
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(sqliteFilePath, buf)

  return new Promise<{ gameId: string; gameName: string }[]>(
    (resolve, reject) => {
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
            resolve(rows as { gameId: string; gameName: string }[])
          }
        },
      )
    },
  )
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
    { schema, config: { isPermissionNeeded: true, name: 'gamesUpdateData' } },
    async () => {
      const gamesRepository = new GamesRepository(fastify.db)
      const errors: string[] = []
      let imported = 0
      let skipped = 0
      let gamedigEntries = 0
      let etiEntries = 0
      let mergedEntries = 0

      try {
        // Fetch Gamedig data
        const gamedigResponse = await fetch(
          'https://raw.githubusercontent.com/gamedig/node-gamedig/master/lib/games.js',
        )
        const gamedigText = await gamedigResponse.text()

        const gamedigGames = parseGamedigGames(gamedigText)
        const etiGames = await fetchEtiGames()
        if (!Array.isArray(etiGames)) {
          throw new Error('Could not fetch ETI games data')
        }

        // One query for all known ids instead of one per external game. Lower
        // cased, as the database compares them case-insensitively.
        const existingGames = await gamesRepository.findAll()
        const toIdSet = (ids: (string | null)[]) =>
          new Set(ids.flatMap((id) => (id === null ? [] : [id.toLowerCase()])))
        const existingGamedigIds = toIdSet(
          existingGames.map((game) => game.gamedigId),
        )
        const existingEtiIds = toIdSet(existingGames.map((game) => game.etiId))

        // Process Gamedig entries
        const gamesToInsert: GamesTableNew[] = []
        const plannedEtiIds = new Set<string>()

        Object.entries(gamedigGames).forEach(([gamedigId, gameData]) => {
          gamedigEntries += 1

          if (existingGamedigIds.has(gamedigId.toLowerCase())) {
            skipped += 1
            return
          }

          const matchingEtiGame = etiGames.find(
            (etiGame) =>
              etiGame.gameName.toLowerCase() === gameData.name.toLowerCase() ||
              etiGame.gameId.toLowerCase() === gamedigId.toLowerCase(),
          )

          if (matchingEtiGame) {
            if (existingEtiIds.has(matchingEtiGame.gameId.toLowerCase())) {
              skipped += 1
              return
            }
            mergedEntries += 1
            plannedEtiIds.add(matchingEtiGame.gameId)
          }

          gamesToInsert.push({
            name: gameData.name,
            gamedigId,
            etiId: matchingEtiGame?.gameId ?? null,
          })
        })

        etiGames.forEach((etiGame) => {
          etiEntries += 1

          if (plannedEtiIds.has(etiGame.gameId)) return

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

        if (gamesToInsert.length > 0) {
          await gamesRepository.addMany(gamesToInsert)
          imported = gamesToInsert.length
        }
      } catch (unknownError) {
        const error = ensureError(unknownError)
        errors.push(
          `Failed to fetch or process external data: ${error.message}`,
        )
      }

      return {
        imported,
        skipped,
        errors,
        summary: {
          gamedigEntries,
          etiEntries,
          mergedEntries,
        },
      }
    },
  )
}

export default routes
