import { describe, expect, it, vi } from 'vitest'
import {
  type TestWebhookResponse,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import SettingsRepository from '~/src/db/repository/Settings'
import WebhookSender, {
  type WebhookSendResult,
} from '~/src/helper/WebhookSender'
import setupFastify from '~/tests/setup/setupFastify'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import testRoute from './test.route'

const SECRET_URL = 'https://discord.com/api/webhooks/1/secret-token-abcd'

const sendTest = async (result: WebhookSendResult) => {
  // a sender that is never started, whose single request the spec answers
  const sender = new WebhookSender({
    deliveries: {
      findOldestDue: vi.fn(),
      remove: vi.fn(),
      reschedule: vi.fn(),
    },
    fetch: vi.fn<typeof fetch>(),
    assertPublic: vi.fn(),
    log: { warn: vi.fn(), error: vi.fn() },
  })
  const send = vi.spyOn(sender, 'send').mockResolvedValue(result)
  const app = await setupFastify()
  app.decorate('webhook', sender)
  app.register(testRoute, { prefix: '/admin/settings/webhooks' })
  const response = await app.inject({
    method: 'POST',
    url: '/admin/settings/webhooks/4/test',
  })
  return { response, send }
}

describe('POST /admin/settings/webhooks/:id/test', () => {
  it('needs the permission to edit the webhooks', async () => {
    expect(await routeConfigsOf(testRoute)).toEqual([
      {
        method: 'POST',
        config: expect.objectContaining({
          name: 'settingsWebhooksEdit',
          isPermissionNeeded: true,
        }) as unknown,
      },
    ])
  })

  it('sends a test and returns the status', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue({
      url: SECRET_URL,
      format: WebhookFormat.DISCORD,
    })
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(
      'LanLoft 2026',
    )

    const { response, send } = await sendTest({ kind: 'answered', status: 204 })

    expect(response.statusCode).toBe(200)
    expect(response.json<TestWebhookResponse>()).toEqual({
      outcome: 'answered',
      status: 204,
    })
    expect(send).toHaveBeenCalledOnce()
    const [url, payload] = send.mock.calls[0]
    expect(url).toBe(SECRET_URL)
    expect(JSON.parse(payload)).toMatchObject({
      content: 'New announcement at LanLoft 2026',
      embeds: [
        expect.objectContaining({
          description: 'This is a test message from LanLoft.',
        }),
      ],
    })
  })

  it('answers the error of a request that got no answer', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue({
      url: SECRET_URL,
      format: WebhookFormat.JSON,
    })
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(null)

    const { response } = await sendTest({
      kind: 'failed',
      error: 'No answer within 10 seconds',
    })

    expect(response.json<TestWebhookResponse>()).toEqual({
      outcome: 'failed',
      error: 'No answer within 10 seconds',
    })
  })

  it('refuses a host that resolves to a private address now', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue({
      url: SECRET_URL,
      format: WebhookFormat.JSON,
    })
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue(null)

    const { response } = await sendTest({ kind: 'refused' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlNotPublic')
  })

  it('answers 404 for an unknown webhook', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue(null)

    const { response, send } = await sendTest({ kind: 'answered', status: 204 })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('webhookNotFound')
    expect(send).not.toHaveBeenCalled()
  })
})
