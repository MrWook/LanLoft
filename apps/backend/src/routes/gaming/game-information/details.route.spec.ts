import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import detailsGameInformationRoute from './details.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('GET /gaming/game-information/:slug', () => {
  it('should return the game details for the slug and language', async () => {
    const mockGame = {
      id: 3,
      name: 'Age of Empires II',
      slug: 'Age-of-Empires-II',
      content: '# Age of Empires II',
      language: 'en',
      etiId: 'aoe2',
      version: 3,
    }
    const findMock = vi
      .spyOn(GameInformationRepository.prototype, 'findBySlugAndLanguage')
      .mockResolvedValue(mockGame)

    const app = await setupFastify()
    app.register(detailsGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'GET',
      url: '/game-information/Age-of-Empires-II?language=en',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(mockGame)
    expect(findMock).toHaveBeenCalledWith('Age-of-Empires-II', 'en')
  })

  it('should return 404 when the game does not exist', async () => {
    const findMock = vi
      .spyOn(GameInformationRepository.prototype, 'findBySlugAndLanguage')
      .mockResolvedValue(null)

    const app = await setupFastify()
    app.register(detailsGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'GET',
      url: '/game-information/missing-game?language=de',
    })

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().message).toBe('Page not found')
    expect(findMock).toHaveBeenCalledWith('missing-game', 'de')
  })

  it('should reject a request without a language', async () => {
    const findMock = vi.spyOn(
      GameInformationRepository.prototype,
      'findBySlugAndLanguage',
    )

    const app = await setupFastify()
    app.register(detailsGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'GET',
      url: '/game-information/Age-of-Empires-II',
    })

    expect(response.statusCode).toBe(400)
    expect(findMock).not.toHaveBeenCalled()
  })
})
