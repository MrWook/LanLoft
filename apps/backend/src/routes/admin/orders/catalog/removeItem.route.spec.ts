import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import FilesRepository from '../../../../db/repository/Files'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import OrderError from '../../../../services/orders/OrderError'
import setupFastify from '../../../../../tests/setup/setupFastify'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import removeItemRoute from './removeItem.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const removeFile = vi.fn()

const remove = async (url = '/admin/orders/catalog/items/5') => {
  const app = await setupFastify()
  app.decorate('removeFile', removeFile)
  app.register(removeItemRoute, { prefix: '/admin/orders/catalog' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/orders/catalog/items/:id', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(removeItemRoute)).toEqual([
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

  it('should remove the item and delete the file and the row of its image', async () => {
    const removeMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'removeItem')
      .mockResolvedValue({ imageId: 7, imagePath: '/images/cola.png' })
    const removeImageRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/cola.png')
    expect(removeImageRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // items.imageId references files with ON DELETE RESTRICT, so the item has to go first
    expect(removeMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeImageRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should remove an item without an image and leave the files alone', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'removeItem').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    const removeImageRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeImageRowMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown item', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'removeItem').mockResolvedValue(
      null,
    )
    const removeImageRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeImageRowMock).not.toHaveBeenCalled()
  })

  it('should answer with the code of an item a bundle still holds and keep its image', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'removeItem').mockRejectedValue(
      new OrderError(ErrorCodes.orderItemInBundle),
    )
    const removeImageRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('orderItemInBundle')
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeImageRowMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(OrderCatalogRepository.prototype, 'removeItem')

    const response = await remove('/admin/orders/catalog/items/abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
