import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { dutyShiftParamsSchema } from '@repo/shared/src/api/general/duty/dutyFields.schema'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'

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
      const isRemoved = await new DutyShiftsRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'dutyDelete' })
      }
    },
  )
}

export default routes
