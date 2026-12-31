import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import updateContentRoute from './update-content.route'

describe('PUT /gaming/game-information/:id/content', () => {
  it('should update the content and return the id from the params', async () => {
    const updateContentMock = vi
      .spyOn(GameInformationRepository.prototype, 'updateContent')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5/content',
      payload: {
        content: '# Age of Empires II\n\nBring your own mouse.',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(updateContentMock).toHaveBeenCalledOnce()
    expect(updateContentMock).toHaveBeenCalledWith(
      5,
      '# Age of Empires II\n\nBring your own mouse.',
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
      payload: {},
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
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateContentMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(
      GameInformationRepository.prototype,
      'updateContent',
    ).mockResolvedValue(false)

    const app = await setupFastify()
    app.register(updateContentRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/99/content',
      payload: { content: '# Age of Empires II' },
    })

    expect(response.statusCode).toBe(404)
  })
})
