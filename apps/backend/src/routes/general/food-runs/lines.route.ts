import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import { linesFoodRunBodySchema } from '@repo/shared/src/api/general/foodRuns/linesFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Replace your own lines of an open food run and how you pay; an empty list leaves the run',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    body: linesFoodRunBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/lines',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsJoin',
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsJoin')
      const { payment, lines } = request.body

      try {
        await new FoodRunRepository(fastify.db).setOwnLines(
          request.params.id,
          user.userId,
          {
            payment,
            lines: lines.map((line) => ({ ...line, note: line.note.trim() })),
          },
          new Date(),
        )
      } catch (error) {
        rethrowFoodRunError(fastify, error, 'foodRunsJoin')
      }
    },
  )
}

export default routes
