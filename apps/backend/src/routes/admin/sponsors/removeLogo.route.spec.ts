import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import FilesRepository from '../../../db/repository/Files'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import removeLogoRoute from './removeLogo.route'

const removeFile = vi.fn()

const remove = async () => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeLogoRoute, { prefix: '/admin/sponsors' })
  return await app.inject({ method: 'DELETE', url: '/admin/sponsors/3/logo' })
}

describe('DELETE /admin/sponsors/:id/logo', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should need the edit permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(removeLogoRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'sponsorsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should let go of the logo and delete its file and row', async () => {
    const setLogoMock = vi
      .spyOn(SponsorsRepository.prototype, 'setLogo')
      .mockResolvedValue({ logo: { id: 7, filePath: '/files/logo.png' } })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ logoUrl: null })
    expect(setLogoMock).toHaveBeenCalledExactlyOnceWith(3, null)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/logo.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('should answer without deleting a file for a sponsor that has no logo', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockResolvedValue({
      logo: null,
    })

    expect((await remove()).statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown sponsor', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'setLogo').mockResolvedValue(null)

    expect((await remove()).statusCode).toBe(404)
  })
})
