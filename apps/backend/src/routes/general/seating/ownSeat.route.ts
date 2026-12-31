import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { ownSeatBodySchema } from '@repo/shared/src/api/general/seating/ownSeat.schema'
import SeatingRepository from '../../../db/repository/Seating'
import rethrowSeatingError from '../../../services/seating/rethrowSeatingError'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Sit down on a seat of the active seating plan, freeing your previous one, or leave your seat (seatId null)',
    tags: ['seating'],
    body: ownSeatBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  // One route for sitting down and leaving, so its one permission switches self check-in on and off
  fastify.put(
    '/own-seat',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingCheckIn',
        liveUpdateTopics: [LiveUpdateTopic.SEATING, LiveUpdateTopic.ATTENDEES],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'seatingCheckIn')
      const seatingRepository = new SeatingRepository(fastify.db)

      try {
        await seatingRepository.checkIn(user.userId, request.body.seatId)
      } catch (error) {
        rethrowSeatingError(fastify, error, 'seatingCheckIn')
      }
    },
  )
}

export default routes
