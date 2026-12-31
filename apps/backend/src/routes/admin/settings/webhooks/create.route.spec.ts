import { describe, expect, it, vi } from 'vitest'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import {
  WebhookEventKind,
  WebhookFormat,
} from '@repo/shared/src/api/admin/settings/webhooks.schema'
import WebhooksRepository from '~/src/db/repository/Webhooks'
import PermissionsRepository from '~/src/db/repository/Permissions'
import UsersRepository from '~/src/db/repository/Users'
import AuditLogRepository from '~/src/db/repository/AuditLog'
import assertPublicAddress, {
  NotPublicAddressError,
} from '~/src/services/webhooks/assertPublicAddress'
import authenticationPlugin from '~/src/fastify/plugins/authenticate/authentication'
import pluginAuditLog from '~/src/fastify/plugins/auditLog'
import setupFastify from '~/tests/setup/setupFastify'
import createTestConfig from '~/tests/setup/createTestConfig'
import registerJwt from '~/tests/setup/registerJwt'
import type { ErrorBody } from '~/tests/utils/errorBody'
import { routeConfigsOf } from '~/tests/tournament/routeHarness'
import createRoute from './create.route'
import listRoute from './list.route'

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
const SECRET_URL = 'https://discord.com/api/webhooks/1/secret-token-abcd'

const body = (overrides: Record<string, unknown> = {}) => ({
  name: 'Discord #lan',
  url: SECRET_URL,
  format: WebhookFormat.DISCORD,
  events: [WebhookEventKind.ANNOUNCEMENT],
  isActive: true,
  ...overrides,
})

const post = async (payload: object) => {
  const app = await setupFastify()
  app.register(createRoute, { prefix: PREFIX })
  return await app.inject({ method: 'POST', url: PREFIX, payload })
}

describe('POST /admin/settings/webhooks', () => {
  it('needs the permission to edit the webhooks', async () => {
    expect(await routeConfigsOf(createRoute)).toEqual([
      {
        method: 'POST',
        config: expect.objectContaining({
          name: 'settingsWebhooksEdit',
          isPermissionNeeded: true,
        }) as unknown,
      },
    ])
  })

  it('creates a webhook', async () => {
    const createMock = vi
      .spyOn(WebhooksRepository.prototype, 'create')
      .mockResolvedValue(4)

    const response = await post(body())

    expect(response.statusCode).toBe(200)
    expect(response.json<{ id: number }>()).toEqual({ id: 4 })
    expect(createMock).toHaveBeenCalledExactlyOnceWith(body())
    expect(vi.mocked(assertPublicAddress)).toHaveBeenCalledExactlyOnceWith(
      'discord.com',
    )
  })

  it('refuses http', async () => {
    const createMock = vi.spyOn(WebhooksRepository.prototype, 'create')

    const response = await post(
      body({ url: 'http://discord.com/api/webhooks/1/secret' }),
    )

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlNotHttps')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a URL that is no URL', async () => {
    const response = await post(body({ url: 'https://' }))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlNotHttps')
  })

  it.each([
    'https://hook:s3cret@discord.com/api/webhooks/1/token',
    'https://hook@discord.com/api/webhooks/1/token',
  ])('refuses a URL with credentials: %s', async (url) => {
    const createMock = vi.spyOn(WebhooksRepository.prototype, 'create')

    const response = await post(body({ url }))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlCredentials')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses a private host at save', async () => {
    vi.mocked(assertPublicAddress).mockRejectedValue(
      new NotPublicAddressError('nas.lan'),
    )
    const createMock = vi.spyOn(WebhooksRepository.prototype, 'create')

    const response = await post(body({ url: 'https://nas.lan/hook' }))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('webhookUrlNotPublic')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('masks the url in the list and the audit log', async () => {
    const app = await setupFastify()
    app.addHook('onRequest', async (request) => {
      request.user = {
        userId: 7,
        username: 'alice',
        exp: new Date(),
        permissionGroupId: 1,
        isSuper: false,
      }
    })
    await app.register(pluginAuditLog)
    const auditMock = vi
      .spyOn(AuditLogRepository.prototype, 'create')
      .mockResolvedValue(undefined)
    vi.spyOn(AuditLogRepository.prototype, 'findScope').mockResolvedValue(
      'staff',
    )
    vi.spyOn(WebhooksRepository.prototype, 'create').mockResolvedValue(4)
    vi.spyOn(WebhooksRepository.prototype, 'list').mockResolvedValue([
      {
        id: 4,
        name: 'Discord #lan',
        urlHint: 'https://discord.com/…abcd',
        format: WebhookFormat.DISCORD,
        events: [WebhookEventKind.ANNOUNCEMENT],
        isActive: true,
        failedCount: 0,
      },
    ])
    app.register(createRoute, { prefix: PREFIX })
    app.register(listRoute, { prefix: PREFIX })

    const created = await app.inject({
      method: 'POST',
      url: PREFIX,
      payload: body(),
    })
    const listed = await app.inject({ method: 'GET', url: PREFIX })

    expect(created.statusCode).toBe(200)
    expect(listed.body).not.toContain('secret-token')
    await vi.waitFor(() => {
      expect(auditMock).toHaveBeenCalledOnce()
    })
    const [row] = auditMock.mock.calls[0]
    expect(row.change).not.toContain('secret-token')
    expect(JSON.parse(row.change ?? '{}')).toMatchObject({
      name: 'Discord #lan',
      url: '[redacted]',
    })
  })

  it('refuses an attendee with 403', async () => {
    vi.spyOn(
      PermissionsRepository.prototype,
      'findRoutePermission',
    ).mockResolvedValue(null)
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
    const createMock = vi.spyOn(WebhooksRepository.prototype, 'create')
    const app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerJwt(app)
    await app.register(authenticationPlugin)
    app.register(createRoute, { prefix: PREFIX })
    await app.ready()

    const response = await app.inject({
      method: 'POST',
      url: PREFIX,
      payload: body(),
      cookies: {
        authorization: app.jwt.sign(
          {
            userId: 5,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: false,
          },
          { expiresIn: '3d' },
        ),
      },
    })

    expect(response.statusCode).toBe(403)
    expect(createMock).not.toHaveBeenCalled()
  })
})
