import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  addMenuItemFoodRunPayloadSchema,
  menuItemFoodRunBodySchema,
} from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Add a dish to the menu of an open food run. Every participant may, until the deadline',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    body: menuItemFoodRunBodySchema,
    response: {
      200: addMenuItemFoodRunPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '/:id/menu',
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
      const { name, price } = request.body

      try {
        const id = await new FoodRunRepository(fastify.db).addMenuItem(
          request.params.id,
          user.userId,
          { name: name.trim(), price },
          new Date(),
        )
        return { id }
      } catch (error) {
        return rethrowFoodRunError(fastify, error, 'foodRunsJoin')
      }
    },
  )
}

export default routes
