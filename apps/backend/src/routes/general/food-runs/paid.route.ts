import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  paidFoodRunBodySchema,
  paidFoodRunParamsSchema,
} from '@repo/shared/src/api/general/foodRuns/paidFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { FOOD_RUNS_MANAGE_PERMISSION } from './helper/canManageFoodRun'
import loadManagedRun from './helper/loadManagedRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      "Mark a participant's cash share as paid or not. Only the host or whoever manages food runs may",
    tags: ['food-runs'],
    params: paidFoodRunParamsSchema,
    body: paidFoodRunBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/participants/:userId/paid',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsHost',
        checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsHost')
      const { id, userId } = request.params
      await loadManagedRun(fastify, request, user, id, 'foodRunsHost')

      try {
        await new FoodRunRepository(fastify.db).setPaid(
          id,
          userId,
          request.body,
          new Date(),
        )
      } catch (error) {
        rethrowFoodRunError(fastify, error, 'foodRunsHost')
      }
    },
  )
}

export default routes
