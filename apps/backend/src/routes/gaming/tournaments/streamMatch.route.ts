import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { streamMatchBodySchema } from '@repo/shared/src/api/gaming/tournaments/streamMatch.schema'
import TournamentMatchesRepository from '../../../db/repository/TournamentMatches'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Mark the match of a tournament that the stream overlay shows, null takes the mark away',
    tags: ['tournaments'],
    params: tournamentParamsSchema,
    body: streamMatchBodySchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/stream-match',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'tournamentStreamMatch',
        liveUpdateTopics: [LiveUpdateTopic.TOURNAMENTS],
      },
    },
    async (request) => {
      const isFound = await new TournamentMatchesRepository(
        fastify.db,
      ).setStreamMatch(request.params.id, request.body.matchId)
      if (!isFound) {
        throw fastify.customErrors.notFound({
          origin: 'tournamentStreamMatch',
        })
      }
    },
  )
}

export default routes
