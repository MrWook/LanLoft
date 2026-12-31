import { beforeEach, describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import { removeUnusedMarkupImages } from '../../../services/markup/markupImages'
import updateContentRoute from './update-content.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../services/markup/markupImages', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../services/markup/markupImages')
  >()),
  removeUnusedMarkupImages: vi.fn(),
}))

const SAVED = {
  id: 5,
  name: 'Age of Empires II',
  slug: 'Age-of-Empires-II',
  content: '![](/public/images/a.png) ![](/public/images/b.png)',
  language: 'en',
  etiId: null,
  version: 2,
}

describe('PUT /gaming/game-information/:id/content', () => {
  beforeEach(() => {
    vi.spyOn(GameInformationRepository.prototype, 'findById').mockResolvedValue(
      SAVED,
    )
  })

  it('should remove the images the save dropped once it is stored', async () => {
    vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    ).mockResolvedValue('updated')

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: { content: '![](/public/images/b.png)', version: 2 },
    })

    expect(response.statusCode).toBe(200)
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      ['/images/a.png'],
    )
  })

  it('should update the content and return the id from the params', async () => {
    const updateContentMock = vi
      .spyOn(GameInformationRepository.prototype, 'updateContent')
      .mockResolvedValue('updated')

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: {
        content: '# Age of Empires II\n\nBring your own mouse.',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5, version: 3 })
    expect(updateContentMock).toHaveBeenCalledOnce()
    expect(updateContentMock).toHaveBeenCalledWith(
      5,
      '# Age of Empires II\n\nBring your own mouse.',
      2,
    )
  })

  it('should reject a body without content', async () => {
    const updateContentMock = vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    )

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: { version: 2 },
    })

    expect(response.statusCode).toBe(400)
    expect(updateContentMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const updateContentMock = vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    )

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/abc/content',
      payload: {
        content: '# Age of Empires II',
        version: 2,
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateContentMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    ).mockResolvedValue('notFound')

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/99/content',
      payload: { content: '# Age of Empires II', version: 2 },
    })

    expect(response.statusCode).toBe(404)
  })

  it('should answer 409 when the content changed since the editor loaded it', async () => {
    vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    ).mockResolvedValue('changed')

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: { content: '# Age of Empires II', version: 2 },
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('gameInformationChanged')
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
  })

  it('should reject a body without the version', async () => {
    const updateContentMock = vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    )

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: { content: '# Age of Empires II' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateContentMock).not.toHaveBeenCalled()
  })
})
