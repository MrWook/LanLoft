import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import WebhookDeliveriesRepository from '../../../../db/repository/WebhookDeliveries'
import TournamentFinishedWebhook from '../../../../services/webhooks/TournamentFinishedWebhook'

// The webhooks of a change that may finish the tournament: its afterChange goes to applyChange, and its wakeIfEnqueued
// is called once applyChange resolved
export default function finishedWebhook(
  fastify: FastifyInstance,
  log: FastifyBaseLogger,
): TournamentFinishedWebhook {
  return new TournamentFinishedWebhook({
    deliveries: new WebhookDeliveriesRepository(fastify.db),
    wake: () => {
      fastify.webhook.wake()
    },
    log,
  })
}
