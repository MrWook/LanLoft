import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { reportResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { reportResult } from '../../../services/tournament/stateChanges'
import requireRequestUser from './helper/requireRequestUser'
import notifyMatchPlayers from './helper/notifyMatchPlayers'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Report the result of your match, which counts when the other team confirms it',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    body: reportResultBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/matches/:matchId/report',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentUpdateWinner',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const user = requireRequestUser(
        fastify,
        request,
        'tournamentUpdateWinner',
      )
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      try {
        await matchesRepository.applyChange(
          request.params.id,
          (state) =>
            reportResult(
              state,
              String(request.params.matchId),
              user.userId,
              request.body.teams,
            ),
          new Date(),
        )
        await notifyMatchPlayers(fastify, request.params.id, [
          {
            matchIds: [request.params.matchId],
            key: NotificationKey.RESULT_REPORTED,
            exceptUserId: user.userId,
          },
        ])
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentUpdateWinner')
      }
    },
  )
}

export default routes
