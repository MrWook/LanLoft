import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import editGameInformationRoute from './edit.route'

describe('PUT /gaming/game-information/:id', () => {
  it('should rename the game and return the id from the params', async () => {
    const updateNameMock = vi
      .spyOn(GameInformationRepository.prototype, 'updateName')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5',
      payload: {
        id: '5',
        name: 'Age of Empires IV',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(updateNameMock).toHaveBeenCalledOnce()
    expect(updateNameMock).toHaveBeenCalledWith(5, 'Age of Empires IV')
  })

  it('should reject a non-numeric id', async () => {
    const updateNameMock = vi.spyOn(
      GameInformationRepository.prototype,
      'updateName',
    )

    const app = await setupFastify()
    app.register(editGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/abc',
      payload: {
        id: 'abc',
        name: 'Age of Empires IV',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateNameMock).not.toHaveBeenCalled()
  })

  it('should reject a body without a name', async () => {
    const updateNameMock = vi.spyOn(
      GameInformationRepository.prototype,
      'updateName',
    )

    const app = await setupFastify()
    app.register(editGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'PUT',
      url: '/game-information/5',
      payload: {
        id: '5',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateNameMock).not.toHaveBeenCalled()
  })
})
