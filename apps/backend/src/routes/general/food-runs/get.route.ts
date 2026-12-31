import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  foodRunParamsSchema,
  getFoodRunPayloadSchema,
} from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import canManageFoodRun, {
  FOOD_RUNS_MANAGE_PERMISSION,
} from './helper/canManageFoodRun'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Show a food run with its menu, its people and what to tell the shop',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    response: {
      200: getFoodRunPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/:id',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsList',
        checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsList')

      const run = await new FoodRunRepository(fastify.db).get(request.params.id)
      if (!run) {
        throw fastify.customErrors.notFound({ origin: 'foodRunsList' })
      }

      return {
        ...run,
        // The page shows the host's controls only to someone the write routes let through
        canManage: await canManageFoodRun(
          fastify.db,
          user,
          run.host?.id ?? null,
        ),
      }
    },
  )
}

export default routes
