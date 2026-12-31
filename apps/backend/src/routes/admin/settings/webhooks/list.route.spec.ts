import { describe, expect, it, vi } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
  type WebhookItem,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import setupFastify from '~/tests/setup/setupFastify'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import listRoute from './list.route'

describe('GET /admin/settings/webhooks', () => {
  it('needs the permission to see the webhooks', async () => {
    // a GET route comes with its HEAD route
    expect(await routeConfigsOf(listRoute)).toContainEqual({
      method: 'GET',
      config: expect.objectContaining({
        name: 'settingsWebhooksList',
        isPermissionNeeded: true,
      }) as unknown,
    })
  })

  it('lists the webhooks with their failed deliveries', async () => {
    const webhook: WebhookItem = {
      id: 4,
      name: 'Discord #lan',
      urlHint: 'https://discord.com/…abcd',
      format: WebhookFormat.DISCORD,
      events: [WebhookEventKind.ANNOUNCEMENT],
      isActive: true,
      failedCount: 3,
    }
    vi.spyOn(WebhooksRepository.prototype, 'list').mockResolvedValue([webhook])
    const app = await setupFastify()
    app.register(listRoute, { prefix: '/admin/settings/webhooks' })

    const response = await app.inject({
      method: 'GET',
      url: '/admin/settings/webhooks',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<WebhookItem[]>()).toEqual([webhook])
  })
})
