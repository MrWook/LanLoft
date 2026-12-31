import { describe, expect, it, vi } from 'vitest'
import UsersRepository from '../../db/repository/Users'
import setupFastify from '../../../tests/setup/setupFastify'
import detailRoute from './detail.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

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
  app.register(detailRoute)
  await app.ready()
  return app
}

describe('GET /profile', () => {
  it('should answer the profile of the caller', async () => {
    const findByIdMock = vi
      .spyOn(UsersRepository.prototype, 'findById')
      // @ts-expect-error only the fields the route reads
      .mockResolvedValue({
        id: 5,
        username: 'user1',
        password: 'hash',
        nickname: 'Nick',
        clanTag: null,
        steam: 'steamid',
        discord: null,
        battleNet: null,
        epic: null,
      })
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(5)
    expect(response.json()).toEqual({
      username: 'user1',
      nickname: 'Nick',
      clanTag: null,
      steam: 'steamid',
      discord: null,
      battleNet: null,
      epic: null,
    })
  })

  it('should answer userNotFound for a user that is gone', async () => {
    vi.spyOn(UsersRepository.prototype, 'findById').mockResolvedValue(null)
    const app = await setupApp()

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('userNotFound')
  })

  it('should answer 401 without a login', async () => {
    const app = await setupApp({ isLoggedIn: false })

    const response = await app.inject({ method: 'GET', url: '/' })

    expect(response.statusCode).toBe(401)
  })
})
