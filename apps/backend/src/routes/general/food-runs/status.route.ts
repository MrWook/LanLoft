import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  FoodRunStatus,
  isFoodRunStatusChangeAllowed,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import { foodRunParamsSchema } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import {
  type StatusFoodRunPayload,
  statusFoodRunBodySchema,
  statusFoodRunPayloadSchema,
} from '@repo/shared/src/api/general/foodRuns/statusFoodRun.schema'
import { auditRequest } from '../../../services/auditLog/auditContext'
import FoodRunRepository, {
  type FoodRunCancel,
} from '../../../db/repository/FoodRuns'
import { NotificationKey } from '../../../services/notifications/messages'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'
import { FOOD_RUNS_MANAGE_PERMISSION } from './helper/canManageFoodRun'
import loadManagedRun from './helper/loadManagedRun'
import rethrowFoodRunError from './helper/rethrowFoodRunError'

const ORIGIN = 'foodRunsHost'

interface Notification {
  recipients: (number | null)[]
  key: NotificationKey
  params: Record<string, string | number>
}

// Who hears what of a cancel. A participant who paid the host in cash learns whom to ask for the money, and the host
// learns what to hand back and what to top up when taking their credit back left their balance below 0. Everyone else
// hears the plain cancel, the host too when the cancel leaves them nothing to settle, as it took their credit back.
const cancelNotifications = (
  run: {
    readonly title: string
    readonly host: { id: number; displayName: string } | null
  },
  foodRunId: number,
  canceled: FoodRunCancel,
  hostTopUp: number,
): Notification[] => {
  const { title } = run
  const hostId = run.host?.id ?? null
  const notifications = canceled.cashToHandBack.map((share): Notification => ({
    recipients: [share.userId],
    ...(run.host
      ? {
          key: NotificationKey.FOOD_RUN_CANCELED_CASH_BACK,
          params: {
            title,
            foodRunId,
            host: run.host.displayName,
            amount: share.amount,
          },
        }
      : {
          key: NotificationKey.FOOD_RUN_CANCELED_CASH_BACK_NO_HOST,
          params: { title, foodRunId, amount: share.amount },
        }),
  }))
  const cashTotal = canceled.cashToHandBack.reduce(
    (sum, share) => sum + share.amount,
    0,
  )
  // The host hears both in one push when they owe cash back and have to top up
  if (hostId !== null && cashTotal > 0 && hostTopUp > 0) {
    notifications.push({
      recipients: [hostId],
      key: NotificationKey.FOOD_RUN_CANCELED_HAND_BACK_TOP_UP,
      params: {
        title,
        foodRunId,
        amount: cashTotal,
        topUp: hostTopUp,
        balance: -hostTopUp,
      },
    })
  } else if (hostId !== null && cashTotal > 0) {
    notifications.push({
      recipients: [hostId],
      key: NotificationKey.FOOD_RUN_CANCELED_HAND_BACK,
      params: { title, foodRunId, amount: cashTotal },
    })
  } else if (hostId !== null && hostTopUp > 0) {
    notifications.push({
      recipients: [hostId],
      key: NotificationKey.FOOD_RUN_CANCELED_TOP_UP,
      params: { title, foodRunId, amount: hostTopUp, balance: -hostTopUp },
    })
  }
  const told = new Set(notifications.flatMap((entry) => entry.recipients))
  const others = [...new Set([...canceled.participantIds, hostId])].filter(
    (userId) => userId !== null && !told.has(userId),
  )
  if (others.length > 0) {
    notifications.push({
      recipients: others,
      key: NotificationKey.FOOD_RUN_CANCELED,
      params: { title, foodRunId },
    })
  }
  return notifications
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Move a food run on: ordered books the balance shares, delivered tells everyone, canceled refunds them',
    tags: ['food-runs'],
    params: foodRunParamsSchema,
    body: statusFoodRunBodySchema,
    response: {
      200: statusFoodRunPayloadSchema,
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
      const payload: StatusFoodRunPayload = { cashToHandBack: [], hostTopUp: 0 }
      let notifications: Notification[]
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
          notifications = [
            {
              recipients: sent.cash.filter((userId) => userId !== run.host?.id),
              key: NotificationKey.FOOD_RUN_PAY_CASH,
              params: { title: run.title, foodRunId: id },
            },
          ]
        } else if (status === FoodRunStatus.CANCELED) {
          const canceled = await repository.cancel(id, user.userId, now)
          const { hostBalance } = canceled
          payload.cashToHandBack = canceled.cashToHandBack
          payload.hostTopUp =
            hostBalance && hostBalance.to < 0 ? -hostBalance.to : 0
          auditRequest(request, {
            change: {
              status: { from: run.status, to: FoodRunStatus.CANCELED },
              bookings: canceled.bookings,
              ...(canceled.cashToHandBack.length > 0
                ? { cashToHandBack: canceled.cashToHandBack }
                : {}),
              ...(hostBalance
                ? {
                    hostBalance: { from: hostBalance.from, to: hostBalance.to },
                  }
                : {}),
            },
          })
          // Money of a deleted user lands on no balance, which nobody would learn without the log
          if (canceled.skipped.refunds > 0 || canceled.skipped.credit > 0) {
            fastify.log.warn(
              { foodRunId: id, ...canceled.skipped },
              'The food run booked money of a deleted user, so the cancel skipped its refund',
            )
          }
          notifications = cancelNotifications(
            run,
            id,
            canceled,
            payload.hostTopUp,
          )
        } else if (status === FoodRunStatus.DELIVERED) {
          await repository.setStatus(id, FoodRunStatus.DELIVERED, now)
          notifications = [
            {
              recipients: run.people.map((person) => person.userId),
              key: NotificationKey.FOOD_RUN_ARRIVED,
              params: { title: run.title, foodRunId: id },
            },
          ]
        } else {
          throw fastify.customErrors.foodRunStatusInvalid({ origin: ORIGIN })
        }
      } catch (error) {
        return rethrowFoodRunError(fastify, error, ORIGIN)
      }

      // The notifier logs a failing push itself and never throws, so the stored change answers 200; it skips the actor
      for (const notification of notifications) {
        await fastify.notifier.notify(
          notification.recipients,
          notification.key,
          notification.params,
          user.userId,
        )
      }
      return payload
    },
  )
}

export default routes
