import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  editRestaurantBodySchema,
  restaurantParamsSchema,
} from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'
import RestaurantError from '../../../services/restaurants/RestaurantError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'Change a saved restaurant and replace its menu',
    tags: ['restaurants'],
    params: restaurantParamsSchema,
    body: editRestaurantBodySchema,
    response: {
      200: emptyResponseTypebox,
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
        name: 'restaurantsManage',
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const { name, phone, menu, loadedUpdatedAt } = request.body
      // A phone of only spaces is no phone
      const trimmedPhone = phone?.trim() ?? ''

      let isReplaced: boolean
      try {
        isReplaced = await new RestaurantRepository(fastify.db).replace(
          request.params.id,
          {
            name: name.trim(),
            phone: trimmedPhone === '' ? null : trimmedPhone,
            menu: menu.map((dish) => ({
              name: dish.name.trim(),
              price: dish.price,
            })),
            loadedUpdatedAt,
          },
          new Date(),
        )
      } catch (error) {
        if (error instanceof RestaurantError) {
          throw fastify.customErrors[error.code]({
            origin: 'restaurantsManage',
          })
        }
        throw error
      }
      if (!isReplaced) {
        throw fastify.customErrors.notFound({ origin: 'restaurantsManage' })
      }
    },
  )
}

export default routes
