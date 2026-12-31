import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listFoodRunsPayloadSchema } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'List the food runs, the latest deadline first, with your own share of each',
    tags: ['food-runs'],
    response: {
      200: listFoodRunsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: true, name: 'foodRunsList' } },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsList')

      return await new FoodRunRepository(fastify.db).list(user.userId)
    },
  )
}

export default routes
