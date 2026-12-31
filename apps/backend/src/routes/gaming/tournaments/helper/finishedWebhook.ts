import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import WebhookDeliveriesRepository from '../../../../db/repository/WebhookDeliveries'
import TournamentFinishedWebhook from '../../../../services/webhooks/TournamentFinishedWebhook'

// The webhooks of a change that may finish the tournament: its afterChange goes to applyChange, and its wakeIfEnqueued
// is called once applyChange resolved. actorId is the user of the request, so the party simulation's users send nothing.
export default function finishedWebhook(
  fastify: FastifyInstance,
  log: FastifyBaseLogger,
  actorId: number | null,
): TournamentFinishedWebhook {
  return new TournamentFinishedWebhook({
    deliveries: new WebhookDeliveriesRepository(fastify.db),
    actorId,
    wake: () => {
      fastify.webhook.wake()
    },
    log,
  })
}
