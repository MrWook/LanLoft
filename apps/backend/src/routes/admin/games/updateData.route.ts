import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { updateGamesDataResponseSchema } from '@repo/shared/src/api/admin/games/updateGamesData.schema'
import type { GamesTableNew } from '@repo/shared/src/db/schema/independent/games'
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
        // TODO instead of parsing all files use the sqllite db and get the games with the names from there
        // TODO https://github.com/eti-lan/LANPage/blob/master/db/game.db
        // Fetch ETI data (list of image files)
        const etiResponse = await fetch(
          'https://api.github.com/repos/eti-lan/LANPage/contents/assets/games',
        )
        const etiFiles = await etiResponse.json()

        if (!Array.isArray(etiFiles)) {
          throw new Error('Could not fetch ETI games data')
        }

        const etiIds = etiFiles
          .filter(
            (file: any) =>
              file.type === 'file' &&
              file.name.match(/\.(png|jpg|jpeg|gif|svg)$/i),
          )
          .map((file: any) => file.name.replace(/\.[^.]+$/, '')) // Remove extension

        // Process Gamedig entries
        const gamesToInsert: GamesTableNew[] = []

        for (const [gamedigId, gameData] of Object.entries(gamedigGames)) {
          gamedigEntries = +1

          // Check if this gamedigId already exists
          if (await gamesRepository.existsByGamedigId(gamedigId)) {
            skipped++
            continue
          }

          // Check if there's a matching ETI entry
          const matchingEtiId = etiIds.find(
            (etiId: string) =>
              etiId.toLowerCase() === gameData.name.toLowerCase() ||
              etiId.toLowerCase() === gamedigId.toLowerCase(),
          )

          if (matchingEtiId) {
            // Check if ETI ID already exists
            if (await gamesRepository.existsByEtiId(matchingEtiId)) {
              skipped++
              continue
            }
            mergedEntries = +1
          }

          gamesToInsert.push({
            name: gameData.name,
            gamedigId,
            etiId: matchingEtiId || null,
          })
        }

        // Process remaining ETI entries (those not matched with Gamedig)
        for (const etiId of etiIds) {
          etiEntries = +1

          // Skip if already processed in Gamedig loop
          const alreadyProcessed = gamesToInsert.some(
            (game) => game.etiId === etiId,
          )
          if (alreadyProcessed) continue

          // Check if this etiId already exists
          if (await gamesRepository.existsByEtiId(etiId)) {
            skipped = +1
            continue
          }

          gamesToInsert.push({
            name: etiId, // Use etiId as name for ETI-only entries
            gamedigId: null,
            etiId,
          })
        }

        // Batch insert all games
        if (gamesToInsert.length > 0) {
          await gamesRepository.addMany(gamesToInsert)
          imported = gamesToInsert.length
        }
      } catch (error) {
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
