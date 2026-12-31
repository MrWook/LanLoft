import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listSeatingPlansPayloadSchema } from '@repo/shared/src/api/admin/seating/listSeatingPlans.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the seating plans with their number of seats',
    tags: ['seating'],
    response: {
      200: listSeatingPlansPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: true, name: 'seatingPlansList' },
    },
    async () => {
      const seatingRepository = new SeatingRepository(fastify.db)

      return await seatingRepository.findPlans()
    },
  )
}

export default routes
