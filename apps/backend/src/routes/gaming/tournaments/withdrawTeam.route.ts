import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentTeamParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { withdrawTeam } from '../../../services/tournament/stateChanges'
import notifyMatchPlayers from './helper/notifyMatchPlayers'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowTournamentError from './helper/rethrowTournamentError'
import finishedWebhook from './helper/finishedWebhook'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Take a team out of a running Swiss tournament: its opponent wins its open match, and it loses every round after it',
    tags: ['tournaments'],
    params: tournamentTeamParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/admin/teams/:teamId/withdraw',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentTeamWithdraw',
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
          (state) => withdrawTeam(state, request.params.teamId),
          new Date(),
          webhook.afterChange,
        )
        webhook.wakeIfEnqueued()
        await notifyMatchPlayers(fastify, request.params.id, [
          { matchIds: readyIds, key: NotificationKey.MATCH_READY },
        ])
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentTeamWithdraw')
      }
    },
  )
}

export default routes
