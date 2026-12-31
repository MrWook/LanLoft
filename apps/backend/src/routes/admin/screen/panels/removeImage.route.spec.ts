import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import FilesRepository from '../../../../db/repository/Files'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import removeImageRoute from './removeImage.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const removeFile = vi.fn()

const removeImage = async () => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeImageRoute, { prefix: '/admin/screen/panels' })
  return await app.inject({
    method: 'DELETE',
    url: '/admin/screen/panels/3/image',
  })
}

describe('DELETE /admin/screen/panels/:id/image', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('publishes SCREEN_PANELS on a change', async () => {
    expect(await routeConfigsOf(removeImageRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'screenPanelsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
        },
      },
    ])
  })

  it('removes the image', async () => {
    const setImageMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'setImage')
      .mockResolvedValue({ image: { id: 7, filePath: '/files/hall.png' } })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await removeImage()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ imageUrl: null })
    expect(setImageMock).toHaveBeenCalledExactlyOnceWith(3, null)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/hall.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
  })

  it('answers 404 for an unknown panel', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'setImage').mockResolvedValue(
      null,
    )

    const response = await removeImage()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.screenPanelNotFound)
    expect(removeFile).not.toHaveBeenCalled()
  })
})
