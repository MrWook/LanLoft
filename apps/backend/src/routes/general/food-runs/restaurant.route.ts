import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  saveBackRestaurantBodySchema,
  saveRestaurantBodySchema,
  saveRestaurantPayloadSchema,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'
import RestaurantError from '../../../services/restaurants/RestaurantError'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { FOOD_RUNS_MANAGE_PERMISSION } from './helper/canManageFoodRun'
import loadManagedRun from './helper/loadManagedRun'

const ORIGIN = 'foodRunsRestaurantSave'

const config = {
  isPermissionNeeded: true,
  name: ORIGIN,
  checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
  liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  // The restaurant repository refuses with a RestaurantError, which answers as the custom error of its code
  const rethrowRestaurantError = (error: unknown): never => {
    if (error instanceof RestaurantError) {
      throw fastify.customErrors[error.code]({ origin: ORIGIN })
    }
    throw error
  }

  fastify.post(
    '/:id/restaurant',
    {
      schema: {
        description:
          "Save the run's dishes, those of the participants included, as a new restaurant and link the run to it. Only the host or whoever manages food runs may",
        tags: ['food-runs'],
        params: foodRunParamsSchema,
        body: saveRestaurantBodySchema,
        response: {
          200: saveRestaurantPayloadSchema,
          400: { $ref: 'HttpError' },
          403: { $ref: 'HttpError' },
          404: { $ref: 'HttpError' },
          409: { $ref: 'HttpError' },
        },
      },
      config,
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, ORIGIN)
      const { id } = request.params
      await loadManagedRun(fastify, request, user, id, ORIGIN)
      // A phone of only spaces is no phone
      const phone = request.body.phone?.trim() ?? ''

      try {
        const restaurantId = await new RestaurantRepository(
          fastify.db,
        ).createFromRun(
          id,
          {
            name: request.body.name.trim(),
            phone: phone === '' ? null : phone,
          },
          new Date(),
        )
        return { id: restaurantId }
      } catch (error) {
        return rethrowRestaurantError(error)
      }
    },
  )

  fastify.put(
    '/:id/restaurant',
    {
      schema: {
        description:
          "Replace the menu of the run's restaurant with the run's dishes as they are now. Only the host or whoever manages food runs may",
        tags: ['food-runs'],
        params: foodRunParamsSchema,
        body: saveBackRestaurantBodySchema,
        response: {
          200: emptyResponseTypebox,
          400: { $ref: 'HttpError' },
          403: { $ref: 'HttpError' },
          404: { $ref: 'HttpError' },
          409: { $ref: 'HttpError' },
        },
      },
      config,
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, ORIGIN)
      const { id } = request.params
      await loadManagedRun(fastify, request, user, id, ORIGIN)

      try {
        await new RestaurantRepository(fastify.db).saveBackFromRun(
          id,
          request.body.loadedUpdatedAt,
          new Date(),
        )
      } catch (error) {
        return rethrowRestaurantError(error)
      }
    },
  )
}

export default routes
