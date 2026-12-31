import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { tournamentParamsSchema } from '@repo/shared/src/api/gaming/tournaments/tournamentParams.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentRepository from '../../../db/repository/Tournament'
import TournamentRemindersRepository from '../../../db/repository/TournamentReminders'
import requireRequestUser from './helper/requireRequestUser'

const ROUTE_NAME = 'tournamentRemind'

// The reminder concerns only the requesting user, so neither route publishes a live update
const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  fastify.put(
    '/:id/remind',
    {
      schema: {
        description:
          'Remind the logged in user shortly before the tournament starts',
        tags: ['tournaments'],
        params: tournamentParamsSchema,
        response: {
          200: emptyResponseTypebox,
          400: { $ref: 'HttpError' },
          404: { $ref: 'HttpError' },
        },
      },
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      const tournament = await new TournamentRepository(fastify.db).findById(
        request.params.id,
      )
      // a draft is hidden from the attendees, so it answers like a missing tournament
      if (!tournament || tournament.status === TournamentStatus.DRAFT) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
      // the reminder goes out only before a tournament started (TournamentRemindersRepository.findDue), so one the
      // organizers started or finished early would be set and never sent
      if (
        tournament.status === TournamentStatus.RUNNING ||
        tournament.status === TournamentStatus.DONE
      ) {
        throw fastify.customErrors.tournamentNotOpen({ origin: ROUTE_NAME })
      }

      const isSet = await new TournamentRemindersRepository(fastify.db).set(
        tournament.id,
        userId,
      )
      if (!isSet) {
        throw fastify.customErrors.notFound({ origin: ROUTE_NAME })
      }
    },
  )

  fastify.delete(
    '/:id/remind',
    {
      schema: {
        description: 'Turn the reminder of the logged in user off again',
        tags: ['tournaments'],
        params: tournamentParamsSchema,
        response: {
          200: emptyResponseTypebox,
        },
      },
      config: { isPermissionNeeded: true, name: ROUTE_NAME },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, ROUTE_NAME)
      await new TournamentRemindersRepository(fastify.db).remove(
        request.params.id,
        userId,
      )
    },
  )
}

export default routes
