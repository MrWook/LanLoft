import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { getSeatingPlanPayloadSchema } from '@repo/shared/src/api/admin/seating/getSeatingPlan.schema'
import { seatingPlanParamsSchema } from '@repo/shared/src/api/admin/seating/seatingPlanParams.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'A seating plan with its elements, seats and who sits where, for the editor',
    tags: ['seating'],
    params: seatingPlanParamsSchema,
    response: {
      200: getSeatingPlanPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'seatingPlanGet' },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      const plan = await seatingRepository.findPlan(request.params.id)
      if (!plan) {
        throw fastify.customErrors.notFound({ origin: 'seatingPlanGet' })
      }
      return plan
    },
  )
}

export default routes
