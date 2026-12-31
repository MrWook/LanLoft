import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { emptyResponseTypebox } from '@repo/shared/src/api/emptyResponse.schema'
import {
  FoodRunStatus,
  isFoodRunStatusChangeAllowed,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import { statusFoodRunBodySchema } from '@repo/shared/src/api/general/foodRuns/statusFoodRun.schema'
import { auditRequest } from '../../../services/auditLog/auditContext'
import FoodRunRepository from '../../../db/repository/FoodRuns'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { FOOD_RUNS_MANAGE_PERMISSION } from './helper/canManageFoodRun'
import loadManagedRun from './helper/loadManagedRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const ORIGIN = 'foodRunsHost'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Move a food run on: ordered books the balance shares, delivered tells everyone, canceled refunds them',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    body: statusFoodRunBodySchema,
    response: {
      200: emptyResponseTypebox,
      400: { $ref: 'HttpError' },
      403: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
      409: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/:id/status',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: ORIGIN,
        checkedPermissions: [FOOD_RUNS_MANAGE_PERMISSION],
        // Send and cancel book balances, so the balance pages, which follow the orders topic, refresh too.
        liveUpdateTopics: [LiveUpdateTopic.FOOD_RUNS, LiveUpdateTopic.ORDERS],
      },
    },
    async (request) => {
      const user = requireRequestUser(fastify, request, ORIGIN)
      const { id } = request.params
      const { status } = request.body
      const run = await loadManagedRun(fastify, request, user, id, ORIGIN)

      // The repository checks the change again inside its transaction, this check only spares it the obvious misses
      if (!isFoodRunStatusChangeAllowed(run.status, status)) {
        throw fastify.customErrors.foodRunStatusInvalid({ origin: ORIGIN })
      }

      const repository = new FoodRunRepository(fastify.db)
      const now = new Date()
      let recipients: number[]
      let key: NotificationKey
      try {
        if (status === FoodRunStatus.ORDERED) {
          const sent = await repository.send(id, user.userId, now)
          auditRequest(request, {
            change: {
              status: { from: run.status, to: FoodRunStatus.ORDERED },
              bookings: sent.bookings,
              cash: sent.cash,
            },
          })
          // The plan puts the host's own lines into cash, but that is money the host collects, not pays
          recipients = sent.cash.filter((userId) => userId !== run.host?.id)
          key = NotificationKey.FOOD_RUN_PAY_CASH
        } else if (status === FoodRunStatus.CANCELED) {
          const canceled = await repository.cancel(id, user.userId, now)
          auditRequest(request, {
            change: {
              status: { from: run.status, to: FoodRunStatus.CANCELED },
              bookings: canceled.bookings,
            },
          })
          // The cancel takes the host's credit back, so the host hears of it too; the notifier skips the actor
          recipients = [
            ...new Set([
              ...canceled.participantIds,
              ...(run.host ? [run.host.id] : []),
            ]),
          ]
          key = NotificationKey.FOOD_RUN_CANCELED
        } else if (status === FoodRunStatus.DELIVERED) {
          await repository.setStatus(id, FoodRunStatus.DELIVERED, now)
          recipients = run.people.map((person) => person.userId)
          key = NotificationKey.FOOD_RUN_ARRIVED
        } else {
          throw fastify.customErrors.foodRunStatusInvalid({ origin: ORIGIN })
        }
      } catch (error) {
        return rethrowFoodRunError(fastify, error, ORIGIN)
      }

      // The change is stored already, so a failing push must not turn the answer into an error
      try {
        await fastify.notifier.notify(
          recipients,
          key,
          { title: run.title },
          user.userId,
        )
      } catch (error) {
        fastify.log.error(
          { err: error },
          'Notifying the food run people failed',
        )
      }
    },
  )
}

export default routes
