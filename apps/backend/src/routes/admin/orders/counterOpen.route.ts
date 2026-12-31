import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  counterOpenBodySchema,
  counterOpenPayloadSchema,
} from '@repo/shared/src/api/admin/orders/adminOrders.schema'
import SettingsRepository from '../../../db/repository/Settings'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Close the shop with a reason and the time it reopens, or open it again',
    tags: ['orders'],
    body: counterOpenBodySchema,
    response: {
      200: counterOpenPayloadSchema,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.put(
    '/counter/open',
    {
      schema,
      config: {
        // the counter tab's permission, as only the staff who sell may close the shop
        isPermissionNeeded: true,
        name: 'ordersAdminSell',
        liveUpdateTopics: [LiveUpdateTopic.ORDERS, LiveUpdateTopic.SETTINGS],
      },
    },
    async (request) => {
      const now = new Date()
      const settings = new SettingsRepository(fastify.db)

      if (request.body.isClosed) {
        const reason = request.body.reason.trim()
        const reopensAt =
          request.body.reopensAt === null
            ? null
            : new Date(request.body.reopensAt)
        if (reopensAt !== null && reopensAt.getTime() <= now.getTime()) {
          throw fastify.customErrors.shopReopensInPast({
            origin: 'ordersAdminSell',
          })
        }
        const reopensAtText = reopensAt === null ? '' : reopensAt.toISOString()
        await fastify.db.transaction(async (transaction) => {
          const stored = new SettingsRepository(transaction)
          await stored.update('shopClosed', 'true')
          await stored.update('shopClosedReason', reason)
          await stored.update('shopReopensAt', reopensAtText)
        })
        await fastify.shopReopener.rearm()
        return { isClosed: true, reason, reopensAt: reopensAtText || null }
      }

      // Only the call that changes the switch announces, so a double click or a timer that fires together tells the
      // users once.
      const isReopened = await settings.change('shopClosed', 'false')
      await settings.update('shopClosedReason', '')
      await settings.update('shopReopensAt', '')
      // Re-armed first, so a failing announcement can't leave the timer on the closed state
      await fastify.shopReopener.rearm()
      if (isReopened) {
        try {
          await fastify.shopReopener.announceReopening(now, now)
        } catch (error) {
          // The switch is already changed, so the answer stays a success and only the announcement is lost
          request.log.error({ err: error }, 'Announcing the reopening failed')
        }
      }
      return { isClosed: false, reason: '', reopensAt: null }
    },
  )
}

export default routes
