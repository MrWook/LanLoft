import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { restaurantParamsSchema } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a saved restaurant with its menu, food runs that came from it stay',
    tags: ['restaurants'],
    params: restaurantParamsSchema,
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
        name: 'restaurantsManage',
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const isRemoved = await new RestaurantRepository(fastify.db).remove(
        request.params.id,
      )
      if (!isRemoved) {
        throw fastify.customErrors.notFound({ origin: 'restaurantsManage' })
      }
    },
  )
}

export default routes
