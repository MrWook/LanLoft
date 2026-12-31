import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  tournamentStatusBodySchema,
  tournamentStatusParamsSchema,
  tournamentStatusPayloadSchema,
} from '@repo/shared/src/api/gaming/tournaments/tournamentStatus.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'

// A started tournament leaves these statuses through its start, reset and results only
const NOT_STARTED = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Open or close the sign-ups of a tournament that has not started',
    tags: ['tournaments'],
    params: tournamentStatusParamsSchema,
    body: tournamentStatusBodySchema,
    response: {
      200: tournamentStatusPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentStatus',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const tournamentRepository = new TournamentRepository(fastify.db)

      const changed = await tournamentRepository.setStatus(
        request.params.id,
        NOT_STARTED,
        request.body.status,
      )
      if (changed) {
        return
      }

      // Nothing changes for a started tournament as well as for one that does not exist
      const tournament = await tournamentRepository.findById(request.params.id)
      if (!tournament) {
        throw fastify.customErrors.notFound({ origin: 'tournamentStatus' })
      }
      throw fastify.customErrors.tournamentNotOpen({
        origin: 'tournamentStatus',
      })
    },
  )
}

export default routes
