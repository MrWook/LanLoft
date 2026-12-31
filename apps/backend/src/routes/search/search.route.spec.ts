import { afterEach, describe, expect, it, vi } from 'vitest'
import MenuRepository from '../../db/repository/Menu'
import setupFastify from '../../../tests/setup/setupFastify'
import searchRoute from './search.route'

const setupApp = async () => {
  const app = await setupFastify()
  app.register(searchRoute, { prefix: '/search' })
  await app.ready()
  return app
}

describe('GET /search', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('should answer no groups for one character padded with spaces', async () => {
    const findMenuMock = vi.spyOn(MenuRepository.prototype, 'findActiveEntries')
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/search',
      query: { q: '   a   ', language: 'de' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ groups: [] })
    expect(findMenuMock).not.toHaveBeenCalled()
  })

  it('should answer 400 for a text of 101 characters', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/search',
      query: { q: 'a'.repeat(101), language: 'de' },
    })

    expect(response.statusCode).toBe(400)
  })

  it('should answer 400 without a language', async () => {
    const app = await setupApp()

    const response = await app.inject({
      method: 'GET',
      url: '/search',
      query: { q: 'abc' },
    })

    expect(response.statusCode).toBe(400)
  })
})
