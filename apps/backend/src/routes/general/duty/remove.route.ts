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
      // Read before the delete, as the holder is told which shift went
      const shift = await repository.findById(request.params.id)
      const isRemoved = await repository.remove(request.params.id)
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'dutyDelete' })
      }

      if (shift) {
        await notifyRemovedShifts(fastify, request.log, [shift], userId)
      }
    },
  )
}

export default routes
