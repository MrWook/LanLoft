import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import FilesRepository from '../../../../db/repository/Files'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import { removeUnusedMarkupImages } from '../../../../services/markup/markupImages'
import removeRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

vi.mock('../../../../services/markup/markupImages', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../../../services/markup/markupImages')
  >()),
  removeUnusedMarkupImages: vi.fn(),
}))

const removeFile = vi.fn()

const remove = async (url = '/admin/screen/panels/3') => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeRoute, { prefix: '/admin/screen/panels' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/screen/panels/:id', () => {
  beforeEach(() => {
    removeFile.mockReset()
    vi.spyOn(ScreenPanelsRepository.prototype, 'findMarkup').mockResolvedValue({
      markup: '![](/public/images/a.png)',
    })
  })

  it('publishes SCREEN_PANELS and the settings on a change', async () => {
    expect(await routeConfigsOf(removeRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'settingsEdit',
          isPermissionNeeded: true,
          // the delete drops the panel's entry from the big screen setting
          liveUpdateTopics: [
            LiveUpdateTopic.SCREEN_PANELS,
            LiveUpdateTopic.SETTINGS,
          ],
        },
      },
    ])
  })

  it('deletes the panel, then its image file and row', async () => {
    const removeMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'remove')
      .mockResolvedValue({ image: { id: 7, filePath: '/files/hall.png' } })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/hall.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    expect(removeMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
    // the images pasted into its text go too, unless another text names them
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      new Set(['/images/a.png']),
    )
  })

  it('deletes a panel without an image and no file', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'remove').mockResolvedValue({
      image: null,
    })
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it('answers 404 for an unknown panel', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'remove').mockResolvedValue(null)

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.screenPanelNotFound)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
  })
})
