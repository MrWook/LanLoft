import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { editSeatingPlanBodySchema } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import { seatingPlanParamsSchema } from '@repo/shared/src/api/admin/seating/seatingPlanParams.schema'
import SeatingRepository from '../../../db/repository/Seating'
import rethrowSeatingError from '../../../services/seating/rethrowSeatingError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Save a seating plan: its name, its hall and its whole layout, unseating only the confirmed occupants',
    tags: ['seating'],
    params: seatingPlanParamsSchema,
    body: editSeatingPlanBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'seatingPlanEdit',
        liveUpdateTopics: [LiveUpdateTopic.SEATING],
      },
    },
    async (request) => {
      const seatingRepository = new SeatingRepository(fastify.db)

      let isSaved = false
      try {
        isSaved = await seatingRepository.saveLayout(
          request.params.id,
          request.body,
        )
      } catch (error) {
        rethrowSeatingError(fastify, error, 'seatingPlanEdit')
      }
      if (!isSaved) {
        throw fastify.customErrors.notFound({ origin: 'seatingPlanEdit' })
      }
    },
  )
}

export default routes
