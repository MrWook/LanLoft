import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listRestaurantsPayloadSchema } from '@repo/shared/src/api/general/restaurants/restaurant.schema'
import RestaurantRepository from '../../../db/repository/Restaurants'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the saved restaurants by name with their menus, for starting a food run from one',
    tags: ['food-runs'],
    response: {
      200: listRestaurantsPayloadSchema,
    },
  }
  fastify.get(
    '/restaurants',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsHost',
        // Whoever manages the restaurants sees them without hosting runs
        alsoGrantedBy: ['restaurantsManage'],
      },
    },
    async () => await new RestaurantRepository(fastify.db).list(),
  )
}

export default routes
