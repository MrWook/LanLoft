import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { updateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import type { GamesTableNew } from '@repo/shared/src/db/schema/independent/games'
import { rmSync, writeFileSync } from 'node:fs'
import sqlite3 from 'sqlite3'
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
    .replace(/:[ \t]*function\s*\([^\)]*\)\s*\{[\s\S]*?\}/g, ': null')
    .replace(/:[ \t]*\([^\)]*\)\s*=>\s*\{[\s\S]*?\}/g, ': null')
    .replace(/:[ \t]*\([^\)]*\)\s*=>\s*[^\{][^\n,]*/g, ': null')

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

const fetchEtiGames = async () => {
  return new Promise(async (resolve) => {
    const sqlliteFilePath = './game.db'
    const etiResponse = await fetch(
      'https://github.com/eti-lan/LANPage/raw/refs/heads/master/db/game.db',
    )
    const etiBuffer = await etiResponse.arrayBuffer()
    writeFileSync(sqlliteFilePath, Buffer.from(etiBuffer))
    const db = new sqlite3.Database(sqlliteFilePath)

    db.all(
      'SELECT game_id as gameId, game_title as gameName FROM games',
      (error, rows) => {
        rmSync(sqlliteFilePath)
        resolve(rows as { gameId: string; gameName: string }[])
      },
    )
  })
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

        // Process Gamedig entries
        const gamesToInsert: GamesTableNew[] = []

        for (const [gamedigId, gameData] of Object.entries(gamedigGames)) {
          gamedigEntries = +1

          // Check if this gamedigId already exists
          if (await gamesRepository.existsByGamedigId(gamedigId)) {
            skipped += 1
            continue
          }

          // Check if there's a matching ETI entry
          const matchingEtigame = etiGames.find(
            (etiGame) =>
              etiGame.gameName.toLowerCase() === gameData.name.toLowerCase() ||
              etiGame.gameId.toLowerCase() === gamedigId.toLowerCase(),
          )

          if (matchingEtigame) {
            // Check if ETI ID already exists
            if (await gamesRepository.existsByEtiId(matchingEtigame.gameId)) {
              skipped += 1
              continue
            }
            mergedEntries = +1
          }

          gamesToInsert.push({
            name: gameData.name,
            gamedigId,
            etiId: matchingEtigame?.gameId || null,
          })
        }

        // Process remaining ETI entries (those not matched with Gamedig)
        for (const etiGame of etiGames) {
          etiEntries = +1

          // Skip if already processed in Gamedig loop
          const alreadyProcessed = gamesToInsert.some(
            (game) => game.etiId === etiGame.gameId,
          )
          if (alreadyProcessed) continue

          // Check if this etiId already exists
          if (await gamesRepository.existsByEtiId(etiGame.gameId)) {
            skipped = +1
            continue
          }

          gamesToInsert.push({
            name: etiGame.gameName,
            gamedigId: null,
            etiId: etiGame.gameId,
          })
        }

        // Batch insert all games
        if (gamesToInsert.length > 0) {
          await gamesRepository.addMany(gamesToInsert)
          imported = gamesToInsert.length
        }
      } catch (error) {
        console.log(error)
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
