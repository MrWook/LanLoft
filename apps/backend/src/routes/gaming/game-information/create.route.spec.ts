import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import {
  GAME_INFORMATION_ETI_ID_MAX_LENGTH,
  GAME_INFORMATION_NAME_MAX_LENGTH,
} from '@repo/shared/src/api/gaming/gameInformation/createGameInformation.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createGameInformationRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('POST /gaming/game-information', () => {
  it('should create a game entry with a slug and a default heading as content', async () => {
    const createMock = vi
      .spyOn(GameInformationRepository.prototype, 'create')
      .mockResolvedValue({ id: 7 })

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: {
        name: 'Age of Empires II',
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 7 })
    expect(createMock).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      name: 'Age of Empires II',
      language: 'en',
      slug: 'age-of-empires-ii',
      content: '# Age of Empires II',
    })
  })

  it('should link the game to the eti game of its box art', async () => {
    const createMock = vi
      .spyOn(GameInformationRepository.prototype, 'create')
      .mockResolvedValue({ id: 7 })

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: { name: 'Age of Empires II', language: 'en', etiId: 'aoe2' },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ etiId: 'aoe2' }),
    )
  })

  it('should reject a name that already exists in that language', async () => {
    vi.spyOn(GameInformationRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error(
          "Duplicate entry 'Age-of-Empires-II-en' for key 'uniqueSlugLanguage'",
        ),
        { code: 'ER_DUP_ENTRY' },
      ),
    )

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: { name: 'Age of Empires II', language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameInformationAlreadyExists')
  })

  it('should reject a body without a name', async () => {
    const createMock = vi.spyOn(GameInformationRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: {
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a name longer than its column',
      {
        name: 'a'.repeat(GAME_INFORMATION_NAME_MAX_LENGTH + 1),
        language: 'en',
      },
    ],
    [
      'an eti id longer than its column',
      {
        name: 'Age of Empires II',
        language: 'en',
        etiId: 'a'.repeat(GAME_INFORMATION_ETI_ID_MAX_LENGTH + 1),
      },
    ],
    ['an unknown language', { name: 'Age of Empires II', language: 'fr' }],
    ['an empty name', { name: '', language: 'en' }],
  ])('should refuse %s', async (_, payload) => {
    const createMock = vi.spyOn(GameInformationRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should refuse a name that gives an empty slug', async () => {
    const createMock = vi.spyOn(GameInformationRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: { name: '日本語ゲーム', language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('gameInformationNameInvalid')
    expect(createMock).not.toHaveBeenCalled()
  })
})
