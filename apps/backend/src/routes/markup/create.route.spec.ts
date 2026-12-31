import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import createMarkupRoute from './create.route'

describe('POST /markup', () => {
  it('should create markup content and return its id', async () => {
    const createMock = vi
      .spyOn(MarkupContentRepository.prototype, 'create')
      .mockResolvedValue({ id: 9 })

    const app = await setupFastify()
    app.register(createMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'POST',
      url: '/markup',
      payload: { name: 'home', language: 'en', content: '<p>Welcome</p>' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 9 })
    expect(createMock).toHaveBeenCalledWith({
      name: 'home',
      language: 'en',
      content: '<p>Welcome</p>',
    })
  })

  it('should reject a body without content', async () => {
    const createMock = vi.spyOn(MarkupContentRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'POST',
      url: '/markup',
      payload: { name: 'home', language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
