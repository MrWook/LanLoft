import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import { menuItemFoodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { auditRequest } from '../../../services/auditLog/auditContext'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import canManageFoodRun, {
  FOOD_RUNS_MANAGE_PERMISSION,
} from './helper/canManageFoodRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Remove a dish nobody ordered from the menu of an open food run. Only whoever added it, the host or whoever manages food runs may',
    tags: ['food-runs'],
    params: menuItemFoodRunParamsSchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.delete(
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

      const repository = new FoodRunRepository(fastify.db)
      const run = await repository.findHostAndTitle(id)
      if (!run) {
        throw fastify.customErrors.notFound({ origin: 'foodRunsJoin' })
      }
      const isManager = await canManageFoodRun(fastify.db, user, run.hostUserId)

      let result: Awaited<ReturnType<FoodRunRepository['removeMenuItem']>>
      try {
        result = await repository.removeMenuItem(
          id,
          itemId,
          { userId: user.userId, isManager },
          new Date(),
        )
      } catch (error) {
        return rethrowFoodRunError(fastify, error, 'foodRunsJoin')
      }

      // A manager removing someone else's dish is staff acting on a run that belongs to the attendees
      if (!result.isOwn && user.userId !== run.hostUserId) {
        auditRequest(request, { targetId: id, scope: 'staff' })
      }
    },
  )
}

export default routes
