import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import { GAME_INFORMATION_ETI_ID_MAX_LENGTH } from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import editGameInformationRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const renameGame = async (url: string, payload: object) => {
  const app = await setupFastify()
  app.register(editGameInformationRoute, { prefix: '/game-information' })
  return app.inject({ method: 'PUT', url, payload })
}

describe('PUT /gaming/game-information/:id', () => {
  it('should rename the game, update its slug and return the id from the params', async () => {
    const updateMock = vi
      .spyOn(GameInformationRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(5, {
      name: 'Age of Empires IV',
      slug: 'age-of-empires-iv',
      etiId: null,
    })
  })

  it('should link the game to the eti game of its box art', async () => {
    const updateMock = vi
      .spyOn(GameInformationRepository.prototype, 'update')
      .mockResolvedValue(true)

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
      etiId: 'aoe4',
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(5, {
      name: 'Age of Empires IV',
      slug: 'age-of-empires-iv',
      etiId: 'aoe4',
    })
  })

  it('should reject a name whose slug belongs to another entry of the language', async () => {
    vi.spyOn(GameInformationRepository.prototype, 'update').mockRejectedValue(
      Object.assign(
        new Error(
          "Duplicate entry 'Age-of-Empires-IV-de' for key 'uniqueSlugLanguage'",
        ),
        { code: 'ER_DUP_ENTRY' },
      ),
    )

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameInformationAlreadyExists')
  })

  it('should refuse a name that gives an empty slug', async () => {
    const updateMock = vi.spyOn(GameInformationRepository.prototype, 'update')

    const response = await renameGame('/game-information/5', { name: '???' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameInformationNameInvalid')
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should return 404 for an unknown id', async () => {
    vi.spyOn(GameInformationRepository.prototype, 'update').mockResolvedValue(
      false,
    )

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(GameInformationRepository.prototype, 'update')

    const response = await renameGame('/game-information/abc', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a body without a name', async () => {
    const updateMock = vi.spyOn(GameInformationRepository.prototype, 'update')

    const response = await renameGame('/game-information/5', {})

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject an eti id longer than its column', async () => {
    const updateMock = vi.spyOn(GameInformationRepository.prototype, 'update')

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires II',
      etiId: 'a'.repeat(GAME_INFORMATION_ETI_ID_MAX_LENGTH + 1),
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
