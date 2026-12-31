import { describe, expect, it, vi } from 'vitest'
import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import assertPublicAddress, {
  NotPublicAddressError,
} from '~/src/services/webhooks/assertPublicAddress'
import setupFastify from '~/tests/setup/setupFastify'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import editRoute from './edit.route'

vi.mock(
  '~/src/services/webhooks/assertPublicAddress',
  async (importOriginal) => ({
    ...(await importOriginal<
      typeof import('~/src/services/webhooks/assertPublicAddress')
    >()),
    default: vi.fn(),
  }),
)

const PREFIX = '/admin/settings/webhooks'

const put = async (url: string, payload: object) => {
  const app = await setupFastify()
  app.register(editRoute, { prefix: PREFIX })
  return await app.inject({ method: 'PUT', url, payload })
}

const withoutUrl = {
  name: 'Results',
  format: WebhookFormat.JSON,
  events: [WebhookEventKind.TOURNAMENT_FINISHED],
  isActive: false,
}

describe('PUT /admin/settings/webhooks/:id', () => {
  it('needs the permission to edit the webhooks', async () => {
    expect(await routeConfigsOf(editRoute)).toEqual([
      {
        method: 'PUT',
        config: expect.objectContaining({
          name: 'settingsWebhooksEdit',
          isPermissionNeeded: true,
          auditSecretKeys: ['url'],
        }) as unknown,
      },
    ])
  })

  it('keeps the url when the edit sends none', async () => {
    const updateMock = vi
      .spyOn(WebhooksRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await put(`${PREFIX}/4`, withoutUrl)

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(4, withoutUrl)
    expect(vi.mocked(assertPublicAddress)).not.toHaveBeenCalled()
  })

  it('checks a new url', async () => {
    vi.mocked(assertPublicAddress).mockRejectedValue(
      new NotPublicAddressError('10.0.0.1'),
    )
    const updateMock = vi.spyOn(WebhooksRepository.prototype, 'update')

    const response = await put(`${PREFIX}/4`, {
      ...withoutUrl,
      url: 'https://10.0.0.1/hook',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlNotPublic')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('answers 404 for an unknown webhook', async () => {
    vi.spyOn(WebhooksRepository.prototype, 'update').mockResolvedValue(false)

    const response = await put(`${PREFIX}/4`, withoutUrl)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('webhookNotFound')
  })
})
