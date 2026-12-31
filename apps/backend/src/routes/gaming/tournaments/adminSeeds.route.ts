import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { adminSeedsBodySchema } from '@repo/shared/src/api/gaming/tournaments/teams.schema'
import TournamentTeamsRepository from '../../../db/repository/TournamentTeams'
import rethrowTournamentError from './helper/rethrowTournamentError'
import { ADMIN_OPEN_STATUSES } from './helper/teamChangeStatuses'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Seed the teams of a tournament that has not started in the given order, the other teams get no seed',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: adminSeedsBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/admin/seeds',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentSeedsEdit',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      try {
        await new TournamentTeamsRepository(fastify.db).setSeeds(
          request.params.id,
          request.body.teamIds,
          ADMIN_OPEN_STATUSES,
        )
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentSeedsEdit')
      }
    },
  )
}

export default routes
