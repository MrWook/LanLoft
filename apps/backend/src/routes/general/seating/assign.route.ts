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
      'The check-in desk: sit a user on a free seat of the active seating plan, moving them from their seat, or clear the seat (userId null)',
    tags: ['seating'],
    params: assignSeatParamsSchema,
    body: assignSeatBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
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

      try {
        const seat = await seatingRepository.assignSeat(
          request.params.seatId,
          request.body.userId,
        )
        if (seat !== null) {
          await fastify.notifier.notify(
            [request.body.userId],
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
