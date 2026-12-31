import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  assignSeatBodySchema,
  assignSeatParamsSchema,
} from '@repo/shared/src/api/general/seating/assignSeat.schema'
import SeatingRepository from '../../../db/repository/Seating'
import { NotificationKey } from '../../../services/notifications/messages'
import rethrowSeatingError from '../../../services/seating/rethrowSeatingError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The check-in desk: sit a user on a free seat of the active seating plan, moving them from their seat, or clear the seat (userId null) of the occupant the desk saw (occupantUserId)',
    tags: ['seating'],
    params: assignSeatParamsSchema,
    body: assignSeatBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/seats/:seatId/occupant',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingAssign',
        liveUpdateTopics: [LiveUpdateTopic.SEATING, LiveUpdateTopic.ATTENDEES],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)
      const { userId, occupantUserId } = request.body

      if (userId === null) {
        // Without the occupant the desk saw, a clear would unseat whoever sits there by now
        if (occupantUserId === undefined) {
          throw fastify.customErrors.paramsInvalid({ origin: 'seatingAssign' })
        }
        try {
          await seatingRepository.unseat(request.params.seatId, occupantUserId)
        } catch (error) {
          rethrowSeatingError(fastify, error, 'seatingAssign')
        }
        return
      }

      try {
        const seat = await seatingRepository.assignSeat(
          request.params.seatId,
          userId,
        )
        if (seat !== null) {
          await fastify.notifier.notify(
            [userId],
            NotificationKey.SEAT_ASSIGNED,
            { seat },
            request.user?.userId,
          )
        }
      } catch (error) {
        rethrowSeatingError(fastify, error, 'seatingAssign')
      }
    },
  )
}

export default routes
