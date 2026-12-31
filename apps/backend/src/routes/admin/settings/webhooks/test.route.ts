import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  testWebhookResponseSchema,
  webhookParamsSchema,
  WebhookEventKind,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '../../../../db/repository/Webhooks'
import SettingsRepository from '../../../../db/repository/Settings'
import formatPayload from '../../../../services/webhooks/formatPayload'

const TEST_TEXT = 'This is a test message from LanLoft.'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Send a test announcement to a webhook at once, without storing or retrying it, and answer what came back',
    tags: ['settings'],
    params: webhookParamsSchema,
    response: {
      200: testWebhookResponseSchema,
      400: { $ref: 'HttpError' },
      404: { $ref: 'HttpError' },
    },
  }

  fastify.post(
    '/:id/test',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'settingsWebhooksEdit',
      },
    },
    async (request) => {
      const target = await new WebhooksRepository(fastify.db).findTarget(
        request.params.id,
      )
      if (target === null) {
        throw fastify.customErrors.webhookNotFound({
          origin: 'settingsWebhooksEdit',
        })
      }
      const partyName = await new SettingsRepository(fastify.db).findValue(
        'name',
      )
      const now = new Date()
      const payload = formatPayload(
        target.format,
        { kind: WebhookEventKind.ANNOUNCEMENT, text: TEST_TEXT, sentAt: now },
        partyName ?? '',
        now,
      )
      const result = await fastify.webhook.send(
        target.url,
        JSON.stringify(payload),
      )
      switch (result.kind) {
        case 'answered':
          return { outcome: 'answered' as const, status: result.status }
        case 'failed':
          return { outcome: 'failed' as const, error: result.error }
        case 'refused':
          throw fastify.customErrors.webhookUrlNotPublic({
            origin: 'settingsWebhooksEdit',
          })
        default: {
          const unknownKind: never = result
          throw new Error(`Unhandled result ${JSON.stringify(unknownKind)}`)
        }
      }
    },
  )
}

export default routes
