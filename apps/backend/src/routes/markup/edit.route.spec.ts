import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import editMarkupRoute from './edit.route'

describe('PUT /markup/:id', () => {
  it('should update the markup content with the given id', async () => {
    const updateMock = vi
      .spyOn(MarkupContentRepository.prototype, 'update')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: { name: 'home', language: 'de', content: '<p>Willkommen</p>' },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(4, {
      name: 'home',
      language: 'de',
      content: '<p>Willkommen</p>',
    })
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(MarkupContentRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/abc',
      payload: { name: 'home', language: 'de', content: '<p>Willkommen</p>' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a body without content', async () => {
    const updateMock = vi.spyOn(MarkupContentRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: { name: 'home', language: 'de' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
