import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'
import { startTournament } from '../../../services/tournament/stateChanges'
import notifyMatchPlayers from './helper/notifyMatchPlayers'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowTournamentError from './helper/rethrowTournamentError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Start a tournament: the teams that are complete play, the matches are drawn',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/start',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentStart',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const matchesRepository = new TournamentMatchesRepository(fastify.db)

      try {
        const readyIds = await matchesRepository.applyChange(
          request.params.id,
          (state) => startTournament(state, Math.random),
          new Date(),
        )
        await notifyMatchPlayers(fastify, request.params.id, [
          { matchIds: readyIds, key: NotificationKey.MATCH_READY },
        ])
      } catch (error) {
        rethrowTournamentError(fastify, error, 'tournamentStart')
      }
    },
  )
}

export default routes
