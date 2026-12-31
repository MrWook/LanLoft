import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SponsorsRepository from '../../../db/repository/Sponsors'
import FilesRepository from '../../../db/repository/Files'
import setupFastify from '../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import removeRoute from './remove.route'

const removeFile = vi.fn()

const remove = async (url = '/admin/sponsors/3') => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeRoute, { prefix: '/admin/sponsors' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/sponsors/:id', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should need a permission and publish the sponsors topic', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'sponsorsDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SPONSORS],
        },
      },
    ])
  })

  it('should delete the sponsor, then its logo file and row', async () => {
    const removeMock = vi
      .spyOn(SponsorsRepository.prototype, 'remove')
      .mockResolvedValue({ logo: { id: 7, filePath: '/files/logo.png' } })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/logo.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // the sponsor references the file row, so it has to go first
    expect(removeMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should delete a sponsor without a logo and no file', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'remove').mockResolvedValue({
      logo: null,
    })
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown sponsor', async () => {
    vi.spyOn(SponsorsRepository.prototype, 'remove').mockResolvedValue(null)

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(removeFile).not.toHaveBeenCalled()
  })
})
