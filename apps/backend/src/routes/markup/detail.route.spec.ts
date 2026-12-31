import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import detailMarkupRoute from './detail.route'
import type { DetailMarkupPayloadSchema } from '@repo/shared/src/api/markup/detailMarkup.schema'

describe('GET /markup/detail', () => {
  it('should return markup content successfully', async () => {
    const mockContent = {
      id: 1,
      name: 'home',
      language: 'en',
      content: 'Hello World',
      version: 3,
    }

    const findMock = vi
      .spyOn(MarkupContentRepository.prototype, 'findByNameAndLanguage')
      .mockResolvedValue(mockContent)

    const app = await setupFastify()
    app.register(detailMarkupRoute, { prefix: '/detail' })
    const response = await app.inject({
      method: 'GET',
      url: '/detail?name=home&language=en',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<DetailMarkupPayloadSchema>()
    console.log(payload)
    expect(payload).toEqual({ id: 1, content: 'Hello World', version: 3 })
    expect(findMock).toHaveBeenCalledWith('home', 'en')
  })

  it('should return 404 when markup content not found', async () => {
    vi.spyOn(
      MarkupContentRepository.prototype,
      'findByNameAndLanguage',
    ).mockResolvedValue(null)

    const app = await setupFastify()
    app.register(detailMarkupRoute, { prefix: '/detail' })
    const response = await app.inject({
      method: 'GET',
      url: '/detail?name=missing&language=en',
    })

    expect(response.statusCode).toBe(404)
  })
})
