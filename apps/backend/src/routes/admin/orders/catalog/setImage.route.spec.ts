import type { FastifyInstance } from 'fastify'
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import OrderCatalogRepository from '../../../../db/repository/OrderCatalog'
import FilesRepository from '../../../../db/repository/Files'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import registerMultipart from '../../../../../tests/setup/registerMultipart'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import setImageRoute from './setImage.route'

const oldImage = { imageId: 7, imagePath: '/images/old.png' }
const newFile = {
  id: 21,
  name: 'cola.png',
  filePath: '/images/cola.png',
}

const imageForm = () => {
  const form = new FormData()
  form.append('image', new Blob(['png-bytes']), 'cola.png')
  return form
}

describe('PUT /admin/orders/catalog/:kind/:id/image', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain
  // strings, and the route schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  const removeFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.decorate('removeFile', removeFile)
    app.register(setImageRoute, { prefix: '/admin/orders/catalog' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    createFile.mockReset()
    removeFile.mockReset()
  })

  const putImage = async (
    url = '/admin/orders/catalog/items/5/image',
    payload: FormData = imageForm(),
  ) => await app.inject({ method: 'PUT', url, payload })

  it('should need a permission and publish the orders topic', async () => {
    expect(await routeConfigsOf(setImageRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'ordersCatalogEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ORDERS],
        },
      },
    ])
  })

  it('should store the image, set it and delete the old file and row', async () => {
    const findImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'findImage')
      .mockResolvedValue(oldImage)
    createFile.mockResolvedValue({ id: 21, filename: 'cola.png' })
    const findFileMock = vi
      .spyOn(FilesRepository.prototype, 'findById')
      .mockResolvedValue(newFile)
    const setImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'setImage')
      .mockResolvedValue()
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ imagePath: '/images/cola.png' })
    expect(findImageMock).toHaveBeenCalledWith('items', 5)
    expect(createFile).toHaveBeenCalledOnce()
    expect(createFile).toHaveBeenCalledWith(
      expect.objectContaining({ fieldname: 'image', filename: 'cola.png' }),
      false,
    )
    const [imagePart] = createFile.mock.calls[0]
    expect((await imagePart.toBuffer()).toString()).toBe('png-bytes')
    expect(findFileMock).toHaveBeenCalledWith(21)
    expect(setImageMock).toHaveBeenCalledWith('items', 5, 21)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/old.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // items.imageId references files with ON DELETE RESTRICT, so the item has to let go of the old one first
    expect(setImageMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should set the image of a bundle', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    createFile.mockResolvedValue({ id: 21, filename: 'cola.png' })
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue(newFile)
    const setImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'setImage')
      .mockResolvedValue()

    const response = await putImage('/admin/orders/catalog/bundles/4/image')

    expect(response.statusCode).toBe(200)
    expect(setImageMock).toHaveBeenCalledWith('bundles', 4, 21)
  })

  it('should delete nothing when there was no image before', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    createFile.mockResolvedValue({ id: 21, filename: 'cola.png' })
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue(newFile)
    vi.spyOn(OrderCatalogRepository.prototype, 'setImage').mockResolvedValue()
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await putImage()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it('should delete the new file and row and keep the old image when setting it fails', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue({ id: 21, filename: 'cola.png' })
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue(newFile)
    vi.spyOn(OrderCatalogRepository.prototype, 'setImage').mockRejectedValue(
      new Error('database down'),
    )
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(500)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/cola.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('should answer 404 and keep the old image when the stored file is not found', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue({ id: 21, filename: 'cola.png' })
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue(null)
    const setImageMock = vi.spyOn(OrderCatalogRepository.prototype, 'setImage')

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    expect(setImageMock).not.toHaveBeenCalled()
    expect(removeFile).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown item and store nothing', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      null,
    )
    const setImageMock = vi.spyOn(OrderCatalogRepository.prototype, 'setImage')

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    expect(createFile).not.toHaveBeenCalled()
    expect(setImageMock).not.toHaveBeenCalled()
  })

  it('should answer with the code of a file name that exists already and change nothing', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockRejectedValue(
      app.customErrors.fileAlreadyExists({ origin: 'test' }),
    )
    const setImageMock = vi.spyOn(OrderCatalogRepository.prototype, 'setImage')
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await putImage()

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe(ErrorCodes.fileAlreadyExists)
    expect(setImageMock).not.toHaveBeenCalled()
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a kind that is not items or bundles',
      '/admin/orders/catalog/users/5/image',
    ],
    ['a non-numeric id', '/admin/orders/catalog/items/abc/image'],
    ['an id of 0', '/admin/orders/catalog/items/0/image'],
  ])('should reject %s', async (_name, url) => {
    const findImageMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'findImage',
    )

    const response = await putImage(url)

    expect(response.statusCode).toBe(400)
    expect(findImageMock).not.toHaveBeenCalled()
    expect(createFile).not.toHaveBeenCalled()
  })

  it('should reject a request without an image', async () => {
    const findImageMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'findImage',
    )

    const form = new FormData()
    form.append('other', 'value')
    const response = await putImage('/admin/orders/catalog/items/5/image', form)

    expect(response.statusCode).toBe(400)
    expect(findImageMock).not.toHaveBeenCalled()
    expect(createFile).not.toHaveBeenCalled()
  })
})
