import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import { MARKUP_NAME_MAX_LENGTH } from '@repo/shared/src/api/markup/createMarkup.schema'
import setupFastify from '../../../tests/setup/setupFastify'
import createMarkupRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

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

  it('should store only the fields of the form', async () => {
    const createMock = vi
      .spyOn(MarkupContentRepository.prototype, 'create')
      .mockResolvedValue({ id: 9 })

    const app = await setupFastify()
    app.register(createMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'POST',
      url: '/markup',
      payload: { name: 'home', language: 'en', content: '', id: 2 },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({
      name: 'home',
      language: 'en',
      content: '',
    })
  })

  it('should not create a second entry with the same name and language', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error("Duplicate entry 'home-en' for key 'uniqueNameLanguage'"),
        { code: 'ER_DUP_ENTRY' },
      ),
    )

    const app = await setupFastify()
    app.register(createMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'POST',
      url: '/markup',
      payload: { name: 'home', language: 'en', content: '<p>Welcome</p>' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'Markup content with this name and language already exists',
    )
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

  it.each([
    [
      'a name longer than its column',
      {
        name: 'a'.repeat(MARKUP_NAME_MAX_LENGTH + 1),
        language: 'en',
        content: '',
      },
    ],
    ['an unknown language', { name: 'home', language: 'fr', content: '' }],
  ])('should refuse %s', async (_, payload) => {
    const createMock = vi.spyOn(MarkupContentRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'POST',
      url: '/markup',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
