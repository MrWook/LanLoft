import type { RouteOptions } from 'fastify'
import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import editRoute from './edit.route'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async ({ isLoggedIn = true } = {}) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = isLoggedIn
      ? {
          userId: 5,
          username: 'user1',
          permissionGroupId: 2,
          isSuper: false,
          exp: new Date(),
        }
      : null
  })
  app.register(editRoute)
  await app.ready()
  return app
}

const payload = {
  nickname: 'Nick',
  clanTag: null,
  steam: 'steamid',
  discord: null,
  battleNet: null,
  epic: null,
}

describe('PUT /profile', () => {
  it('should publish the attendees topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editRoute)

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'profileEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ATTENDEES],
        },
      },
    ])
  })

  it('should store the profile of the caller', async () => {
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'updateProfile')
      .mockResolvedValue('ok')
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue({
      id: 5,
      username: 'user1',
      password: 'hash',
      status: null,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
      permissionGroupId: 2,
      nickname: 'Nick',
      clanTag: null,
      steam: 'steamid',
      discord: null,
      battleNet: null,
      epic: null,
      paidAt: null,
      checkedInAt: null,
    })
    const app = await setupApp()

    const response = await app.inject({ method: 'PUT', url: '/', payload })

    expect(response.statusCode).toBe(200)
    // the stored profile, as GET /profile answers it, never the password hash
    expect(response.json()).toEqual({
      username: 'user1',
      nickname: 'Nick',
      clanTag: null,
      steam: 'steamid',
      discord: null,
      battleNet: null,
      epic: null,
    })
    // the nulls arrive as they were sent, the schema doesn't coerce them to empty strings
    expect(updateMock).toHaveBeenCalledWith(5, payload)
  })

  it('should answer nicknameTaken for a taken nickname', async () => {
    vi.spyOn(UsersRepository.prototype, 'updateProfile').mockResolvedValue(
      'nicknameTaken',
    )
    const app = await setupApp()

    const response = await app.inject({ method: 'PUT', url: '/', payload })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('nicknameTaken')
  })

  it.each([
    ['nickname', 'x'.repeat(33)],
    ['nickname', `  ${'x'.repeat(33)}  `],
    ['clanTag', 'x'.repeat(9)],
    ['steam', 'x'.repeat(65)],
  ])('should refuse a %s over its limit (%s)', async (field, value) => {
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'updateProfile')
      .mockResolvedValue('ok')
    const app = await setupApp()

    const response = await app.inject({
      method: 'PUT',
      url: '/',
      payload: { ...payload, [field]: value },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  // the repository stores the trimmed value, so only that counts against the limit
  it.each([
    ['nickname', `  ${'x'.repeat(32)}  `],
    ['nickname', `\t${'x'.repeat(30)} y\n`],
    ['clanTag', ` ${'x'.repeat(8)} `],
    ['clanTag', ' x '],
    ['clanTag', '   '],
    ['steam', ''],
  ])(
    'should accept a %s within its limit once trimmed (%j)',
    async (field, value) => {
      vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
      const updateMock = vi
        .spyOn(UsersRepository.prototype, 'updateProfile')
        .mockResolvedValue('ok')
      const app = await setupApp()

      await app.inject({
        method: 'PUT',
        url: '/',
        payload: { ...payload, [field]: value },
      })

      expect(updateMock).toHaveBeenCalledWith(5, {
        ...payload,
        [field]: value,
      })
    },
  )

  it('should answer 401 without a login', async () => {
    const updateMock = vi
      .spyOn(UsersRepository.prototype, 'updateProfile')
      .mockResolvedValue('ok')
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({ method: 'PUT', url: '/', payload })

    expect(response.statusCode).toBe(401)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
