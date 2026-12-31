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
import ScreenPanelsRepository from '../../../../db/repository/ScreenPanels'
import FilesRepository from '../../../../db/repository/Files'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import setupFastify from '../../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../../tests/setup/createTestConfig'
import registerMultipart from '../../../../../tests/setup/registerMultipart'
import { routeConfigsOf } from '../../../../../tests/tournament/routeHarness'
import setImageRoute from './setImage.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const oldImage = { id: 7, filePath: '/files/old.png' }
// What createFile resolves for the stored image
const storedImage = {
  id: 21,
  filename: 'hall.png',
  filePath: '/files/hall.png',
}

const imageForm = (filename = 'hall.png', type = 'image/png') => {
  const form = new FormData()
  form.append('image', new Blob(['png-bytes'], { type }), filename)
  return form
}

describe('PUT /admin/screen/panels/:id/image', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain strings, and the route
  // schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  const removeFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.decorate('removeFile', removeFile)
    app.register(setImageRoute, { prefix: '/admin/screen/panels' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    createFile.mockReset()
    removeFile.mockReset()
  })

  const putImage = async (payload: FormData = imageForm()) =>
    await app.inject({
      method: 'PUT',
      url: '/admin/screen/panels/3/image',
      payload,
    })

  it('publishes SCREEN_PANELS on a change', async () => {
    expect(await routeConfigsOf(setImageRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'screenPanelsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SCREEN_PANELS],
        },
      },
    ])
  })

  it('refuses an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/admin/screen/panels/3/image',
      payload: imageForm(),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('sets and replaces the image, deleting the old file', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findImage').mockResolvedValue({
      image: oldImage,
    })
    createFile.mockResolvedValue(storedImage)
    const setImageMock = vi
      .spyOn(ScreenPanelsRepository.prototype, 'setImage')
      .mockResolvedValue({ image: oldImage })
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ imageUrl: '/files/hall.png' })
    expect(createFile).toHaveBeenCalledWith(
      expect.objectContaining({ fieldname: 'image', filename: 'hall.png' }),
      false,
    )
    expect(setImageMock).toHaveBeenCalledExactlyOnceWith(3, 21)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/old.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(7)
    // the replaced file goes once the row no longer names it
    expect(setImageMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeRowMock.mock.invocationCallOrder[0],
    )
  })

  it('deletes nothing for a panel that had no image', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findImage').mockResolvedValue({
      image: null,
    })
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(ScreenPanelsRepository.prototype, 'setImage').mockResolvedValue({
      image: null,
    })
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await putImage()

    expect(response.statusCode).toBe(200)
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a text file', imageForm('notes.txt', 'text/plain')],
    ['an svg that claims to be a png', imageForm('hall.svg', 'image/png')],
  ])('refuses %s with screenPanelImageType', async (_name, form) => {
    const findImageMock = vi.spyOn(
      ScreenPanelsRepository.prototype,
      'findImage',
    )

    const response = await putImage(form)

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.screenPanelImageType,
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(findImageMock).not.toHaveBeenCalled()
  })

  it('answers 404 for an unknown panel without storing the file', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findImage').mockResolvedValue(
      null,
    )

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.screenPanelNotFound)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('discards the new file when the panel was deleted meanwhile', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findImage').mockResolvedValue({
      image: oldImage,
    })
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(ScreenPanelsRepository.prototype, 'setImage').mockResolvedValue(
      null,
    )
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(404)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/hall.png')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('discards the new file when the swap fails', async () => {
    vi.spyOn(ScreenPanelsRepository.prototype, 'findImage').mockResolvedValue({
      image: oldImage,
    })
    createFile.mockResolvedValue(storedImage)
    vi.spyOn(ScreenPanelsRepository.prototype, 'setImage').mockRejectedValue(
      new Error('database down'),
    )
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(true)

    const response = await putImage()

    expect(response.statusCode).toBe(500)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/hall.png')
  })
})
