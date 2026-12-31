import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { seatingPlanParamsSchema } from '@repo/shared/src/api/admin/seating/seatingPlanParams.schema'
import SeatingRepository from '../../../db/repository/Seating'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Make a seating plan the one the public page shows, freeing every seat',
    tags: ['seating'],
    params: seatingPlanParamsSchema,
    response: {
      200: emptyResponseTypebox,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/activate',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingPlanActivate',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      const isActivated = await seatingRepository.activatePlan(
        request.params.id,
      )
      if (!isActivated) {
        throw fastify.customErrors.notFound({ origin: 'seatingPlanActivate' })
      }
    },
  )
}

export default routes
