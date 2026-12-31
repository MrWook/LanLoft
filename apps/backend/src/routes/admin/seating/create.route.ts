import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createSeatingPlanBodySchema,
  createSeatingPlanPayloadSchema,
} from '@repo/shared/src/api/admin/seating/createSeatingPlan.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Create an inactive seating plan with an empty hall',
    tags: ['seating'],
    body: createSeatingPlanBodySchema,
    response: {
      200: createSeatingPlanPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingPlanCreate',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      return await seatingRepository.createPlan({
        ...request.body,
        name: request.body.name.trim(),
      })
    },
  )
}

export default routes
