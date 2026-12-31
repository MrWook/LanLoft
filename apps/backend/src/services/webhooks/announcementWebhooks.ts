import type { FastifyInstance } from 'fastify'
import WebhookDeliveriesRepository from '../../db/repository/WebhookDeliveries'
import type { WebhookEvent } from './formatPayload'

// The webhook dependencies of sendAnnouncement: the deliveries are stored on their own, as the announcement is
// committed already, and the sender is woken for them.
export default function announcementWebhooks(fastify: FastifyInstance): {
  enqueueWebhooks: (
    event: WebhookEvent,
    authorId: number | null,
  ) => Promise<number>
  wakeWebhooks: () => void
} {
  const deliveries = new WebhookDeliveriesRepository(fastify.db)

  return {
    enqueueWebhooks: async (event, authorId) =>
      await deliveries.enqueue(fastify.db, event, authorId),
    wakeWebhooks: () => {
      fastify.webhook.wake()
    },
  }
}
