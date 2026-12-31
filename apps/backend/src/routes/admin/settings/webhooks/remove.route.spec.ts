import { describe, expect, it, vi } from 'vitest'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import setupFastify from '~/tests/setup/setupFastify'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import removeRoute from './remove.route'

const remove = async (url: string) => {
  const app = await setupFastify()
  app.register(removeRoute, { prefix: '/admin/settings/webhooks' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/settings/webhooks/:id', () => {
  it('needs the permission to edit the webhooks', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: expect.objectContaining({
          name: 'settingsWebhooksEdit',
          isPermissionNeeded: true,
        }) as unknown,
      },
    ])
  })

  it('removes the webhook', async () => {
    const removeMock = vi
      .spyOn(WebhooksRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove('/admin/settings/webhooks/4')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('answers 404 for an unknown webhook', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'remove').mockResolvedValue(false)

    const response = await remove('/admin/settings/webhooks/4')

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('webhookNotFound')
  })
})
