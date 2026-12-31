import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import createDownloadsRoute from './create.route'

function createForm({
  withImage = true,
  withName = true,
  description,
}: { withImage?: boolean; withName?: boolean; description?: string } = {}) {
  const form = new FormData()
  form.append('file', new Blob(['zip-bytes']), 'game.zip')
  if (withImage) {
    form.append('image', new Blob(['png-bytes']), 'cover.png')
  }
  if (withName) {
    form.append('name', 'Cool Game')
  }
  if (description !== undefined) {
    form.append('description', description)
  }
  return form
}

const createdDownload = {
  id: 3,
  name: 'Cool Game',
  description: null,
  fileId: 11,
  imageId: 12,
}

describe('POST /general/downloads', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain
  // strings, and the route schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.register(createDownloadsRoute, { prefix: '/general/downloads' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  const mockStoredFiles = () => {
    createFile
      .mockResolvedValueOnce({ id: 11, filename: 'game.zip' })
      .mockResolvedValueOnce({ id: 12, filename: 'cover.png' })
  }

  it('should store file and image and create the downloads entry', async () => {
    mockStoredFiles()
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue(createdDownload)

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
      description: null,
    })
  })

  it('should store the trimmed description of the download', async () => {
    mockStoredFiles()
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue({
        ...createdDownload,
        description: 'Needed for the tournament',
      })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ description: ' Needed for the tournament\n' }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Needed for the tournament' }),
    )
  })

  it('should store no description for an empty description', async () => {
    mockStoredFiles()
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue(createdDownload)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ description: '  ' }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ description: null }),
    )
  })

  it('should reject a request without an image', async () => {
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withImage: false }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe(
      "body must have required property 'image'",
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should reject a request without a name', async () => {
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withName: false }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe(
      "body must have required property 'name'",
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })
})
