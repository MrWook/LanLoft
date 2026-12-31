import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { seatingPlanParamsSchema } from '@repo/shared/src/api/admin/seating/seatingPlanParams.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a seating plan with its seats; removing the active one leaves the public page without a plan',
    tags: ['seating'],
    params: seatingPlanParamsSchema,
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
        name: 'seatingPlanDelete',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      if (!(await seatingRepository.removePlan(request.params.id))) {
        throw fastify.customErrors.notFound({ origin: 'seatingPlanDelete' })
      }
    },
  )
}

export default routes
