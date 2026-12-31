import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  menuItemFoodRunBodySchema,
  menuItemFoodRunParamsSchema,
} from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { auditRequest } from '../../../services/auditLog/auditContext'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import canManageFoodRun, {
  FOOD_RUNS_MANAGE_PERMISSION,
} from './helper/canManageFoodRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Change a dish of the menu of an open food run. Only whoever added it, the host or whoever manages food runs may',
    tags: ['food-runs'],
    params: menuItemFoodRunParamsSchema,
    body: menuItemFoodRunBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/menu/:itemId',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'foodRunsJoin',
        // The host and the managers change every dish, and they hold foodRunsHost like for the other routes of a run
        // they manage, whether their group holds foodRunsJoin or not
        alsoGrantedBy: ['foodRunsHost'],
        checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, 'foodRunsJoin')
      const { id, itemId } = request.params
      const { name, price } = request.body

      const repository = new FoodRunRepository(fastify.db)
      const run = await repository.findHostAndTitle(id)
      if (!run) {
        throw fastify.customErrors.notFound({ origin: 'foodRunsJoin' })
      }
      const isManager = await canManageFoodRun(fastify.db, user, run.hostUserId)

      let result: Awaited<ReturnType<FoodRunRepository['changeMenuItem']>>
      try {
        result = await repository.changeMenuItem(
          id,
          itemId,
          { userId: user.userId, isManager },
          { name: name.trim(), price },
          new Date(),
        )
      } catch (error) {
        return rethrowFoodRunError(fastify, error, 'foodRunsJoin')
      }

      // A manager changing someone else's dish is staff acting on a run that belongs to the attendees
      if (!result.isOwn && user.userId !== run.hostUserId) {
        auditRequest(request, { targetId: id, scope: 'staff' })
      }

      // Whoever ordered the dish owes a different share now, and a cash payment of theirs counts as unpaid again, so
      // they hear of it; the notifier skips the actor
      await fastify.notifier.notify(
        result.repricedUserIds,
        NotificationKey.FOOD_RUN_REPRICED,
        { title: run.title, foodRunId: id },
        user.userId,
      )
    },
  )
}

export default routes
