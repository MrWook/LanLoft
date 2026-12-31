import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { answerResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { confirmResult } from '../../../services/tournament/stateChanges'
import requireRequestUser from './helper/requireRequestUser'
import notifyMatchPlayers from './helper/notifyMatchPlayers'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowTournamentError from './helper/rethrowTournamentError'
import finishedWebhook from './helper/finishedWebhook'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Confirm the result the other team reported, which counts then and moves the teams on',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    body: answerResultBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/matches/:matchId/confirm',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentConfirmResult',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const user = requireRequestUser(
        fastify,
        request,
        'tournamentConfirmResult',
      )
      const matchesRepository = new TournamentMatchesRepository(fastify.db)
      const webhook = finishedWebhook(fastify, request.log, user.userId)

      try {
        const readyIds = await matchesRepository.applyChange(
          request.params.id,
          (state) =>
            confirmResult(
              state,
              String(request.params.matchId),
              user.userId,
              request.body.loaded,
            ),
          new Date(),
          webhook.afterChange,
        )
        webhook.wakeIfEnqueued()
        await notifyMatchPlayers(fastify, request.params.id, [
          {
            matchIds: [request.params.matchId],
            key: NotificationKey.RESULT_SETTLED,
            exceptUserId: user.userId,
          },
          { matchIds: readyIds, key: NotificationKey.MATCH_READY },
        ])
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentConfirmResult')
      }
    },
  )
}

export default routes
