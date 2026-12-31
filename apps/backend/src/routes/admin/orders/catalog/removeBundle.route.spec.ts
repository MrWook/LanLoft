import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import FilesRepository from '../../../../db/repository/Files'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import removeBundleRoute from './removeBundle.route'

const removeFile = vi.fn()

const remove = async (url = '/admin/orders/catalog/bundles/4') => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeBundleRoute, { prefix: '/admin/orders/catalog' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/orders/catalog/bundles/:id', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(removeBundleRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should remove the bundle and delete the file and the row of its image', async () => {
    const removeMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'removeBundle')
      .mockResolvedValue({ imageId: 7, imagePath: '/images/pizza.png' })
    const removeImageRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(4)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/pizza.png')
    expect(removeImageRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // itemGroups.imageId references files with ON DELETE RESTRICT, so the bundle has to go first
    expect(removeMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeImageRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should remove a bundle without an image and leave the files alone', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'removeBundle',
    ).mockResolvedValue({ imageId: null, imagePath: null })
    const removeImageRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeImageRowMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown bundle', async () => {
    vi.spyOn(
      OrderCatalogRepository.prototype,
      'removeBundle',
    ).mockResolvedValue(null)
    const removeImageRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeImageRowMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'removeBundle',
    )

    const response = await remove('/admin/orders/catalog/bundles/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
