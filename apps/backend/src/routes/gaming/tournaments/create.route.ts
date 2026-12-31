import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createTournamentBodySchema,
  createTournamentPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/createTournament.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import prepareTournamentFields from './helper/prepareTournamentFields'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create a tournament, which starts as a draft',
    tags: ['tournaments'],
    body: createTournamentBodySchema,
    response: {
      200: createTournamentPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentCreate',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)

      const fields = await prepareTournamentFields(
        fastify,
        request.body,
        'tournamentCreate',
      )

      const now = new Date()
      try {
        return await tournamentRepository.create({
          ...fields,
          status: TournamentStatus.DRAFT,
          createdAt: now,
          updatedAt: now,
        })
      } catch (error) {
        // a game merged away after the check above
        return rethrowTournamentError(fastify, error, 'tournamentCreate')
      }
    },
  )
}

export default routes
