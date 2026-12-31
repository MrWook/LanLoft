import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'The active seating plan with its elements, seats and who sits where, null without one',
    tags: ['seating'],
    response: {
      200: listSeatingPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    {
      schema,
      config: { isPermissionNeeded: false, name: 'seatingList' },
    },
    async () => {
      const seatingRepository = new SeatingRepository(fastify.db)

      const plan = await seatingRepository.findActivePlan()
      return { plan }
    },
  )
}

export default routes
