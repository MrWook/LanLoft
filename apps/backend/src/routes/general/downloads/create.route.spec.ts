import { describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import createDownloadsRoute from './create.route'

function createForm({
  withImage = true,
  withName = true,
}: { withImage?: boolean; withName?: boolean } = {}) {
  const form = new FormData()
  form.append('file', new Blob(['zip-bytes']), 'game.zip')
  if (withImage) {
    form.append('image', new Blob(['png-bytes']), 'cover.png')
  }
  if (withName) {
    form.append('name', 'Cool Game')
  }
  return form
}

describe('POST /general/downloads', () => {
  it('should store file and image and create the downloads entry', async () => {
    const createFile = vi
      .fn()
      .mockResolvedValueOnce({ id: 11, filename: 'game.zip' })
      .mockResolvedValueOnce({ id: 12, filename: 'cover.png' })
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue({ id: 3, name: 'Cool Game', fileId: 11, imageId: 12 })

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createDownloadsRoute, { prefix: '/general/downloads' })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      id: 3,
      name: 'Cool Game',
      filename: 'game.zip',
      imageName: 'cover.png',
    })

    expect(createFile).toHaveBeenCalledTimes(2)
    expect(createFile).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ fieldname: 'file', filename: 'game.zip' }),
    )
    expect(createFile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ fieldname: 'image', filename: 'cover.png' }),
      false,
    )
    const [filePart] = createFile.mock.calls[0]
    const [imagePart] = createFile.mock.calls[1]
    expect((await filePart.toBuffer()).toString()).toBe('zip-bytes')
    expect((await imagePart.toBuffer()).toString()).toBe('png-bytes')

    expect(createMock).toHaveBeenCalledWith({
      fileId: 11,
      imageId: 12,
      name: 'Cool Game',
    })
  })

  it('should reject a request without an image', async () => {
    const createFile = vi.fn()
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createDownloadsRoute, { prefix: '/general/downloads' })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withImage: false }),
    })

    expect(response.statusCode).toBe(400)
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a request without a name', async () => {
    const createFile = vi.fn()
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createDownloadsRoute, { prefix: '/general/downloads' })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withName: false }),
    })

    expect(response.statusCode).toBe(400)
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })
})
