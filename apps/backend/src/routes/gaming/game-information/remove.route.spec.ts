import { describe, expect, it, vi } from 'vitest'
import GameInformationRepository from '../../../db/repository/GameInformation'
import setupFastify from '../../../../tests/setup/setupFastify'
import { readAudit } from '../../../services/auditLog/auditContext'
import removeGameInformationRoute from './remove.route'

describe('DELETE /gaming/game-information/:slug', () => {
  it('should remove the game for the slug and language', async () => {
    const removeMock = vi
      .spyOn(GameInformationRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-information/Age-of-Empires-II?language=en',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledOnce()
    expect(removeMock).toHaveBeenCalledWith('Age-of-Empires-II', 'en')
  })

  it('should audit which game was removed, since a delete has no body and no id', async () => {
    vi.spyOn(GameInformationRepository.prototype, 'remove').mockResolvedValue(
      true,
    )
    const audits: ReturnType<typeof readAudit>[] = []

    const app = await setupFastify()
    app.addHook('onResponse', async (request) => {
      audits.push(readAudit(request))
    })
    app.register(removeGameInformationRoute, { prefix: '/game-information' })
    await app.inject({
      method: 'DELETE',
      url: '/game-information/Age-of-Empires-II?language=en',
    })

    expect(audits[0]?.change).toEqual({
      slug: 'Age-of-Empires-II',
      language: 'en',
    })
  })

  it('should reject a request without a language', async () => {
    const removeMock = vi.spyOn(GameInformationRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-information/Age-of-Empires-II',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(GameInformationRepository.prototype, 'remove').mockResolvedValue(
      false,
    )

    const app = await setupFastify()
    app.register(removeGameInformationRoute, { prefix: '/game-information' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/game-information/Unknown?language=en',
    })

    expect(response.statusCode).toBe(404)
  })
})
