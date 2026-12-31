import { describe, expect, it, vi } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
  type FailedWebhookDelivery,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import WebhookDeliveriesRepository from '~/src/db/repository/WebhookDeliveries'
import setupFastify from '~/tests/setup/setupFastify'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import failedRoute from './failed.route'
import clearFailedRoute from './clearFailed.route'

const PREFIX = '/admin/settings/webhooks'

const setupApp = async () => {
  const app = await setupFastify()
  app.register(failedRoute, { prefix: PREFIX })
  app.register(clearFailedRoute, { prefix: PREFIX })
  return app
}

describe('the failed deliveries of a webhook', () => {
  it('needs the permission to see them and to edit the webhooks to clear them', async () => {
    // a GET route comes with its HEAD route
    expect(await routeConfigsOf(failedRoute)).toContainEqual({
      method: 'GET',
      config: expect.objectContaining({
        name: 'settingsWebhooksList',
        isPermissionNeeded: true,
      }) as unknown,
    })
    expect(await routeConfigsOf(clearFailedRoute)).toEqual([
      {
        method: 'DELETE',
        config: expect.objectContaining({
          name: 'settingsWebhooksEdit',
          isPermissionNeeded: true,
        }) as unknown,
      },
    ])
  })

  it('lists and clears the failed deliveries', async () => {
    const failed: FailedWebhookDelivery = {
      id: 9,
      event: WebhookEventKind.TOURNAMENT_FINISHED,
      lastError: 'HTTP 500',
      createdAt: '2026-12-27T20:00:00.000Z',
    }
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue({
      url: 'https://discord.com/api/webhooks/1/secret',
      format: WebhookFormat.DISCORD,
    })
    const listMock = vi
      .spyOn(WebhookDeliveriesRepository.prototype, 'listFailed')
      .mockResolvedValue([failed])
    const clearMock = vi
      .spyOn(WebhookDeliveriesRepository.prototype, 'clearFailed')
      .mockResolvedValue(undefined)
    const app = await setupApp()

    const listed = await app.inject({
      method: 'GET',
      url: `${PREFIX}/4/failed`,
    })
    const cleared = await app.inject({
      method: 'DELETE',
      url: `${PREFIX}/4/failed`,
    })

    expect(listed.statusCode).toBe(200)
    expect(listed.json<FailedWebhookDelivery[]>()).toEqual([failed])
    expect(listMock).toHaveBeenCalledExactlyOnceWith(4)
    expect(cleared.statusCode).toBe(200)
    expect(clearMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('answers 404 for an unknown webhook', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'findTarget').mockResolvedValue(null)
    const clearMock = vi.spyOn(
      WebhookDeliveriesRepository.prototype,
      'clearFailed',
    )
    const app = await setupApp()

    const listed = await app.inject({
      method: 'GET',
      url: `${PREFIX}/4/failed`,
    })
    const cleared = await app.inject({
      method: 'DELETE',
      url: `${PREFIX}/4/failed`,
    })

    expect(listed.json<ErrorBody>().code).toBe('webhookNotFound')
    expect(cleared.json<ErrorBody>().code).toBe('webhookNotFound')
    expect(clearMock).not.toHaveBeenCalled()
  })
})
