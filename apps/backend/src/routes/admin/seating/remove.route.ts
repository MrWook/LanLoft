import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { seatingPlanParamsSchema } from '@repo/shared/src/api/admin/seating/seatingPlanParams.schema'
import SeatingRepository from '../../../db/repository/Seating'
import rethrowSeatingError from '../../../services/seating/rethrowSeatingError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a seating plan with its seats; the active one is refused, activate another one first',
    tags: ['seating'],
    params: seatingPlanParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingPlanDelete',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      let isRemoved = false
      try {
        isRemoved = await seatingRepository.removePlan(request.params.id)
      } catch (error) {
        rethrowSeatingError(fastify, error, 'seatingPlanDelete')
      }
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'seatingPlanDelete' })
      }
    },
  )
}

export default routes
