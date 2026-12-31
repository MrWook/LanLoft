import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import notifyRemovedShifts from './helper/notifyRemovedShifts'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Remove a shift from the orga duty rota',
    tags: ['duty'],
    params: dutyShiftParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'dutyDelete',
        liveUpdateTopics: [LiveUpdateTopic.DUTY],
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'dutyDelete')
      const repository = new DutyShiftsRepository(fastify.db)
      // The delete returns the shift as it locked it, so the holder told is the one who lost it, also when a take
      // came just before.
      const removed = await repository.remove(request.params.id)
      if (!removed) {
        throw fastify.customErrors.notFound({ origin: 'dutyDelete' })
      }

      await notifyRemovedShifts(fastify, request.log, [removed], userId)
    },
  )
}

export default routes
