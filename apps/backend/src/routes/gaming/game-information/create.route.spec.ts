import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import createGameInformationRoute from './create.route'

describe('POST /gaming/game-information', () => {
  it('should create a game entry with a slug and a default heading as content', async () => {
    const findMock = vi
      .spyOn(GameInformationRepository.prototype, 'findBySlugAndLanguage')
      .mockResolvedValue(null)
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
      slug: 'Age-of-Empires-II',
      content: '# Age of Empires II',
    })
    expect(findMock).toHaveBeenCalledWith('Age-of-Empires-II', 'en')
  })

  it('should link the game to the eti game of its box art', async () => {
    vi.spyOn(
      GameInformationRepository.prototype,
      'findBySlugAndLanguage',
    ).mockResolvedValue(null)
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
    vi.spyOn(
      GameInformationRepository.prototype,
      'findBySlugAndLanguage',
    ).mockResolvedValue({
      id: 3,
      name: 'Age of Empires II',
      slug: 'Age-of-Empires-II',
      language: 'en',
      content: '',
      etiId: null,
    })
    const createMock = vi.spyOn(GameInformationRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'POST',
      url: '/game-information',
      payload: { name: 'Age of Empires II', language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('gameInformationAlreadyExists')
    expect(createMock).not.toHaveBeenCalled()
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
})
