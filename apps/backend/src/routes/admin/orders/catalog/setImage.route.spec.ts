import type { MultipartFile } from '@fastify/multipart'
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
import OrderError from '../../../../services/orders/OrderError'
import setupFastify from '../../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../../tests/setup/createTestConfig'
import registerMultipart from '../../../../../tests/setup/registerMultipart'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import { readAudit } from '../../../../services/auditLog/auditContext'
import setImageRoute from './setImage.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const oldImage = { imageId: 7, imagePath: '/images/old.png' }
// What createFile resolves for the stored image
const storedImage = {
  id: 21,
  filename: 'cola.png',
  filePath: '/images/cola.png',
}

const imageForm = (filename = 'cola.png', type = 'image/png') => {
  const form = new FormData()
  form.append('image', new Blob(['png-bytes'], { type }), filename)
  return form
}

describe('PUT /admin/orders/catalog/:kind/:id/image', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain
  // strings, and the route schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  const removeFile = vi.fn()
  const audits: ReturnType<typeof readAudit>[] = []
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    app.decorate('config', createTestConfig())
    app.addHook('onResponse', async (request) => {
      audits.push(readAudit(request))
    })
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
    audits.length = 0
    createFile.mockReset()
    removeFile.mockReset()
  })

  const putImage = async (
    url = '/admin/orders/catalog/items/5/image',
    payload: FormData = imageForm(),
  ) => await app.inject({ method: 'PUT', url, payload })

  it('should refuse an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/admin/orders/catalog/items/5/image',
      payload: imageForm(),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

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
    createFile.mockResolvedValue(storedImage)
    const swapImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'swapImage')
      .mockResolvedValue(oldImage)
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
    const [imagePart] = createFile.mock.calls[0] as [MultipartFile]
    expect((await imagePart.toBuffer()).toString()).toBe('png-bytes')
    expect(swapImageMock).toHaveBeenCalledWith('items', 5, 21)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/old.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // items.imageId references files with ON DELETE RESTRICT, so the item has to let go of the old one first
    expect(swapImageMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('should delete the image the swap replaced, not the one read before', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue(storedImage)
    // another request set its image between the read and the swap
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue({
      imageId: 9,
      imagePath: '/images/between.png',
    })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(200)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/between.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(9)
  })

  it('should audit the kind next to the id, which alone could be an item or a bundle', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue(
      oldImage,
    )
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(true)

    await putImage('/admin/orders/catalog/bundles/5/image')

    expect(audits[0]?.change).toEqual({ kind: 'bundles' })
  })

  it('should set the image of a bundle', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    createFile.mockResolvedValue(storedImage)
    const swapImageMock = vi
      .spyOn(OrderCatalogRepository.prototype, 'swapImage')
      .mockResolvedValue({ imageId: null, imagePath: null })

    const response = await putImage('/admin/orders/catalog/bundles/4/image')

    expect(response.statusCode).toBe(200)
    expect(swapImageMock).toHaveBeenCalledWith('bundles', 4, 21)
  })

  it('should delete nothing when there was no image before', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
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
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockRejectedValue(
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

  it('should keep the original error when deleting the new image fails too', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockRejectedValue(
      new OrderError(ErrorCodes.notFound),
    )
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockRejectedValue(new Error('database down'))

    const response = await putImage()

    // not the 500 of the failed cleanup
    expect(response.statusCode).toBe(404)
    expect(removeRowMock).toHaveBeenCalledWith(21)
  })

  it('should delete the new file and row and answer 404 when the item was deleted meanwhile', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue(
      null,
    )
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    // the new image, not the old one, which the deleted item's own request cleans up
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/cola.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('should answer 404 even when deleting the new image fails after the item was deleted', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue(
      null,
    )
    vi.spyOn(FilesRepository.prototype, 'remove').mockRejectedValue(
      new Error('database down'),
    )

    const response = await putImage()

    expect(response.statusCode).toBe(404)
  })

  it('should answer 404 for an unknown item and store nothing', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      null,
    )
    const swapImageMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'swapImage',
    )

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    expect(createFile).not.toHaveBeenCalled()
    expect(swapImageMock).not.toHaveBeenCalled()
  })

  it('should answer with the code of a file name that exists already and change nothing', async () => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue(
      oldImage,
    )
    createFile.mockRejectedValue(
      app.customErrors.fileAlreadyExists({ origin: 'test' }),
    )
    const swapImageMock = vi.spyOn(
      OrderCatalogRepository.prototype,
      'swapImage',
    )
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await putImage()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.fileAlreadyExists)
    expect(swapImageMock).not.toHaveBeenCalled()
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

  // An uploaded file is served from the public folder, so an svg or html page would run its script on our origin
  it.each([
    ['an svg', 'logo.svg', 'image/svg+xml'],
    ['an html page', 'page.html', 'text/html'],
    ['a png name sent as html', 'cola.png', 'text/html'],
    ['a png name sent as an svg', 'cola.png', 'image/svg+xml'],
    ['an html page sent as a png', 'page.html', 'image/png'],
    ['an html page behind a png name', 'cola.png.html', 'image/png'],
    ['a gif', 'cola.gif', 'image/gif'],
    ['a name without an extension', 'cola', 'image/png'],
  ])(
    'should refuse %s before storing anything',
    async (_name, filename, type) => {
      const findImageMock = vi.spyOn(
        OrderCatalogRepository.prototype,
        'findImage',
      )
      const swapImageMock = vi.spyOn(
        OrderCatalogRepository.prototype,
        'swapImage',
      )

      const response = await putImage(
        '/admin/orders/catalog/items/5/image',
        imageForm(filename, type),
      )

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(ErrorCodes.orderImageType)
      expect(createFile).not.toHaveBeenCalled()
      expect(findImageMock).not.toHaveBeenCalled()
      expect(swapImageMock).not.toHaveBeenCalled()
    },
  )

  it.each([
    ['cola.png', 'image/png'],
    ['cola.jpg', 'image/jpeg'],
    ['cola.jpeg', 'image/jpeg'],
    ['cola.webp', 'image/webp'],
    ['COLA.JPG', 'image/jpeg'],
    ['cola.WebP', 'image/webp'],
  ])('should accept %s sent as %s', async (filename, type) => {
    vi.spyOn(OrderCatalogRepository.prototype, 'findImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(OrderCatalogRepository.prototype, 'swapImage').mockResolvedValue({
      imageId: null,
      imagePath: null,
    })

    const response = await putImage(
      '/admin/orders/catalog/items/5/image',
      imageForm(filename, type),
    )

    expect(response.statusCode).toBe(200)
    expect(createFile).toHaveBeenCalledOnce()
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
