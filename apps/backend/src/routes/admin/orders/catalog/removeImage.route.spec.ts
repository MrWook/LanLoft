import type { FastifyInstance } from 'fastify'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import FilesRepository from '../../../../db/repository/Files'
import setupFastify from '../../../../../tests/setup/setupFastify'
import {
  captureAudits,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import removeImageRoute from './removeImage.route'

const removeFile = vi.fn()

const remove = async (
  url = '/admin/orders/catalog/items/5/image',
  prepare?: (app: FastifyInstance) => void,
) => {
  const app = await setupFastify()
  prepare?.(app)
  app.decorate('removeFile', removeFile)
  app.register(removeImageRoute, { prefix: '/admin/orders/catalog' })
  return await app.inject({ method: 'DELETE', url })
}

describe('DELETE /admin/orders/catalog/:kind/:id/image', () => {
  beforeEach(() => {
    removeFile.mockReset()
  })

  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(removeImageRoute)).toEqual([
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

  it('should let go of the image and delete its file and row', async () => {
    const findImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findImage')
      .mockResolvedValue({ imageId: 7, imagePath: '/images/cola.png' })
    const setImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'setImage')
      .mockResolvedValue(true)
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ imagePath: null })
    expect(findImageMock).toHaveBeenCalledWith('items', 5)
    expect(setImageMock).toHaveBeenCalledWith('items', 5, null)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/cola.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // items.imageId references files with ON DELETE RESTRICT, so the item has to let go of it first
    expect(setImageMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should audit the kind next to the id, which alone could be an item or a bundle', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: 7,
      imagePath: '/images/pizza.png',
    })
    vi.spyOn(OrderCatalogRepository.prototype, 'setImage').mockResolvedValue(
      true,
    )
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(true)
    const { audits, prepare } = captureAudits()

    await remove('/admin/orders/catalog/bundles/4/image', prepare)

    expect(audits[0]?.change).toEqual({ kind: 'bundles' })
  })

  it('should take the image off a bundle', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: 7,
      imagePath: '/images/pizza.png',
    })
    const setImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'setImage')
      .mockResolvedValue(true)
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(true)

    const response = await remove('/admin/orders/catalog/bundles/4/image')

    expect(response.statusCode).toBe(200)
    expect(setImageMock).toHaveBeenCalledWith('bundles', 4, null)
    expect(removeFile).toHaveBeenCalledWith('/images/pizza.png')
  })

  it('should answer without an image for an item that has none', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    vi.spyOn(OrderCatalogRepository.prototype, 'setImage').mockResolvedValue(
      true,
    )
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ imagePath: null })
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown item', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      null,
    )
    const setImageMock = vi.spyOn(OrderCatalogRepository.prototype, 'setImage')

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(setImageMock).not.toHaveBeenCalled()
    expect(removeFile).not.toHaveBeenCalled()
  })

  it('should answer 404 and leave the image to the request that deleted the item meanwhile', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: 7,
      imagePath: '/images/cola.png',
    })
    vi.spyOn(OrderCatalogRepository.prototype, 'setImage').mockResolvedValue(
      false,
    )
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await remove()

    expect(response.statusCode).toBe(404)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a kind that is not items or bundles',
      '/admin/orders/catalog/users/5/image',
    ],
    ['a non-numeric id', '/admin/orders/catalog/items/abc/image'],
  ])('should reject %s', async (_name, url) => {
    const findImageMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'findImage',
    )

    const response = await remove(url)

    expect(response.statusCode).toBe(400)
    expect(findImageMock).not.toHaveBeenCalled()
  })
})
