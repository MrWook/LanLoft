import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentMatchParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { setResultBodySchema } from '@repo/shared/src/api/gaming/tournaments/matches.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { setResult } from '../../../services/tournament/stateChanges'
import notifyMatchPlayers from './helper/notifyMatchPlayers'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowTournamentError from './helper/rethrowTournamentError'
import finishedWebhook from './helper/finishedWebhook'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Set the result of a match whatever it waits for, or correct the result of a finished match',
    tags: ['tournaments'],
    params: tournamentMatchParamsSchema,
    body: setResultBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/matches/:matchId/result',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentSetResult',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const matchesRepository = new TournamentMatchesRepository(fastify.db)
      const webhook = finishedWebhook(
        fastify,
        request.log,
        request.user?.userId ?? null,
      )

      try {
        const readyIds = await matchesRepository.applyChange(
          request.params.id,
          (state) =>
            setResult(
              state,
              String(request.params.matchId),
              request.body.teams,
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
            exceptUserId: request.user?.userId,
          },
          { matchIds: readyIds, key: NotificationKey.MATCH_READY },
        ])
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentSetResult')
      }
    },
  )
}

export default routes
