import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import editGameInformationRoute from './edit.route'

const entry = (id: number, slug: string) => ({
  id,
  name: 'Age of Empires IV',
  slug,
  language: 'de',
  content: '',
})

const mockEntries = ({
  edited = entry(5, 'Age-of-Empires'),
  withNewSlug = null,
}: {
  edited?: ReturnType<typeof entry> | null
  withNewSlug?: ReturnType<typeof entry> | null
} = {}) => {
  vi.spyOn(GameInformationRepository.prototype, 'findById').mockResolvedValue(
    edited,
  )
  const findBySlugMock = vi
    .spyOn(GameInformationRepository.prototype, 'findBySlugAndLanguage')
    .mockResolvedValue(withNewSlug)
  const renameMock = vi
    .spyOn(GameInformationRepository.prototype, 'rename')
    .mockResolvedValue(undefined)
  return { findBySlugMock, renameMock }
}

const renameGame = async (url: string, payload: object) => {
  const app = await setupFastify()
  app.register(editGameInformationRoute, { prefix: '/game-information' })
  return app.inject({ method: 'PUT', url, payload })
}

describe('PUT /gaming/game-information/:id', () => {
  it('should rename the game, update its slug and return the id from the params', async () => {
    const { findBySlugMock, renameMock } = mockEntries()

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 5 })
    expect(findBySlugMock).toHaveBeenCalledWith('Age-of-Empires-IV', 'de')
    expect(renameMock).toHaveBeenCalledExactlyOnceWith(
      5,
      'Age of Empires IV',
      'Age-of-Empires-IV',
    )
  })

  it('should allow a rename that keeps the slug of the same entry', async () => {
    const { renameMock } = mockEntries({
      withNewSlug: entry(5, 'Age-of-Empires-IV'),
    })

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(200)
    expect(renameMock).toHaveBeenCalledOnce()
  })

  it('should reject a name whose slug belongs to another entry of the language', async () => {
    const { renameMock } = mockEntries({
      withNewSlug: entry(7, 'Age-of-Empires-IV'),
    })

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('gameInformationAlreadyExists')
    expect(renameMock).not.toHaveBeenCalled()
  })

  it('should return 404 for an unknown id', async () => {
    const { renameMock } = mockEntries({ edited: null })

    const response = await renameGame('/game-information/5', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(404)
    expect(renameMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const { renameMock } = mockEntries()

    const response = await renameGame('/game-information/abc', {
      name: 'Age of Empires IV',
    })

    expect(response.statusCode).toBe(400)
    expect(renameMock).not.toHaveBeenCalled()
  })

  it('should reject a body without a name', async () => {
    const { renameMock } = mockEntries()

    const response = await renameGame('/game-information/5', {})

    expect(response.statusCode).toBe(400)
    expect(renameMock).not.toHaveBeenCalled()
  })
})
