import { beforeEach, describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import { removeUnusedMarkupImages } from '../../services/markup/markupImages'
import editMarkupRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../services/markup/markupImages', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../services/markup/markupImages')
  >()),
  removeUnusedMarkupImages: vi.fn(),
}))

const SAVED = {
  id: 4,
  name: 'home',
  language: 'de',
  content: '![](/public/images/a.png) ![](/public/images/b.png)',
  version: 2,
}

describe('PUT /markup/:id', () => {
  beforeEach(() => {
    vi.spyOn(MarkupContentRepository.prototype, 'findById').mockResolvedValue(
      SAVED,
    )
  })

  it('should remove the images the save dropped once it is stored', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'update').mockResolvedValue(
      'updated',
    )

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: {
        name: 'home',
        language: 'de',
        content: '![](/public/images/b.png)',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ['/images/a.png'],
    )
  })

  it('should update the markup content with the given id', async () => {
    const updateMock = vi
      .spyOn(MarkupContentRepository.prototype, 'update')
      .mockResolvedValue('updated')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4, version: 3 })
    expect(updateMock).toHaveBeenCalledWith(
      4,
      { name: 'home', language: 'de', content: '<p>Willkommen</p>' },
      2,
    )
  })

  it('should store only the fields of the form', async () => {
    const updateMock = vi
      .spyOn(MarkupContentRepository.prototype, 'update')
      .mockResolvedValue('updated')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: {
        name: 'home',
        language: 'de',
        content: '',
        version: 2,
        id: 999,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(
      4,
      { name: 'home', language: 'de', content: '' },
      2,
    )
  })

  it('should not rename into the name and language of another entry', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'update').mockRejectedValue(
      Object.assign(
        new Error("Duplicate entry 'home-de' for key 'uniqueNameLanguage'"),
        { code: 'ER_DUP_ENTRY' },
      ),
    )

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'Markup content with this name and language already exists',
    )
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'update').mockResolvedValue(
      'notFound',
    )

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/99',
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(404)
  })

  it('should answer 409 when the text changed since the editor loaded it', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'update').mockResolvedValue(
      'changed',
    )

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('markupChanged')
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
  })

  it('should reject a body without the version', async () => {
    const updateMock = vi.spyOn(MarkupContentRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/4',
      payload: { name: 'home', language: 'de', content: '<p>Willkommen</p>' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it.each(['1.5', '0', '-1'])('should reject the id %s', async (id) => {
    const updateMock = vi.spyOn(MarkupContentRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: `/markup/${id}`,
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(MarkupContentRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'PUT',
      url: '/markup/abc',
      payload: {
        name: 'home',
        language: 'de',
        content: '<p>Willkommen</p>',
        version: 2,
      },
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
