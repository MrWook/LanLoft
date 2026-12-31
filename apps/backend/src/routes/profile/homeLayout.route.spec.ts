import { describe, expect, it, vi } from 'vitest'
import HomeLayoutsRepository from '../../db/repository/HomeLayouts'
import setupFastify from '../../../tests/setup/setupFastify'

import route from './homeLayout.route'

// Stands in for the jwtVerify of the authentication hook, which sets request.user
const setupApp = async () => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = {
      userId: 5,
      username: 'user1',
      permissionGroupId: 2,
      isSuper: false,
      exp: new Date(),
    }
  })
  app.register(route)
  await app.ready()
  return app
}

describe('GET /profile/home-layout', () => {
  it('should answer the default for a player without a row', async () => {
    const findMock = vi
      .spyOn(HomeLayoutsRepository.prototype, 'find')
      .mockResolvedValue({ order: null, hiddenSections: [] })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/home-layout',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ order: null, hiddenSections: [] })
    expect(findMock).toHaveBeenCalledWith(5)
  })

  it('should answer the stored layout', async () => {
    vi.spyOn(HomeLayoutsRepository.prototype, 'find').mockResolvedValue({
      order: [
        'faq',
        'nowNext',
        'weekend',
        'firstSteps',
        'gameSearch',
        'tournaments',
        'playing',
        'server',
        'gameInformation',
        'rules',
      ],
      hiddenSections: ['rules'],
    })
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/home-layout',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      order: [
        'faq',
        'nowNext',
        'weekend',
        'firstSteps',
        'gameSearch',
        'tournaments',
        'playing',
        'server',
        'gameInformation',
        'rules',
      ],
      hiddenSections: ['rules'],
    })
  })
})
