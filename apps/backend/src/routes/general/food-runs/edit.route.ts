import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { editFoodRunBodySchema } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { FOOD_RUNS_MANAGE_PERMISSION } from './helper/canManageFoodRun'
import loadManagedRun from './helper/loadManagedRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Change an open food run and its menu. Only the host or whoever manages food runs may',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    body: editFoodRunBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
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
        name: 'foodRunsHost',
        checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsHost')
      const { id } = request.params
      await loadManagedRun(fastify, request, user, id, 'foodRunsHost')
      const { addedMenuItems, changedMenuItems } = request.body
      const title = request.body.title.trim()

      let repricedUserIds: number[]
      try {
        repricedUserIds = await new FoodRunRepository(fastify.db).edit(id, {
          ...request.body,
          title,
          description: request.body.description.trim(),
          addedMenuItems: addedMenuItems.map(({ name, price }) => ({
            name: name.trim(),
            price,
          })),
          changedMenuItems: changedMenuItems.map((item) =>
            item.name === undefined
              ? item
              : { ...item, name: item.name.trim() },
          ),
        })
      } catch (error) {
        return rethrowFoodRunError(fastify, error, 'foodRunsHost')
      }

      // Whoever ordered a dish that got a new price owes a different share now, and a cash payment of theirs counts as
      // unpaid again, so they hear of it; the notifier skips the actor
      await fastify.notifier.notify(
        repricedUserIds,
        NotificationKey.FOOD_RUN_REPRICED,
        { title, foodRunId: id },
        user.userId,
      )
    },
  )
}

export default routes
