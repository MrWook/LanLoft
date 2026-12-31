import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  createFoodRunBodySchema,
  createFoodRunPayloadSchema,
} from '@repo/shared/src/api/general/foodRuns/createFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Start a food run that you host. Nobody is told, the run shows up in the list',
    tags: ['food-runs'],
    body: createFoodRunBodySchema,
    response: {
      200: createFoodRunPayloadSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }
  fastify.post(
    '',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsHost',
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsHost')

      try {
        return await new FoodRunRepository(fastify.db).create(
          user.userId,
          request.body,
          new Date(),
        )
      } catch (error) {
        return rethrowFoodRunError(fastify, error, 'foodRunsHost')
      }
    },
  )
}

export default routes
