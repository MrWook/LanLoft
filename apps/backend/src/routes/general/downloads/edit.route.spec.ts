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
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import { routeConfigsOf } from '../../../../tests/tournament/routeHarness'
import editDownloadsRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const CHECKSUM = 'a'.repeat(64)

function editForm({
  withFile = false,
  withImage = false,
  name = 'Cool Game',
  description,
  url,
  size,
  checksum,
}: {
  withFile?: boolean
  withImage?: boolean
  name?: string
  description?: string
  url?: string
  size?: string
  checksum?: string
} = {}) {
  const form = new FormData()
  if (withFile) {
    form.append('file', new Blob(['zip-bytes']), 'game.zip')
  }
  if (url !== undefined) {
    form.append('url', url)
  }
  if (size !== undefined) {
    form.append('size', size)
  }
  if (checksum !== undefined) {
    form.append('checksum', checksum)
  }
  if (withImage) {
    form.append(
      'image',
      new Blob(['png-bytes'], { type: 'image/png' }),
      'cover.png',
    )
  }
  form.append('name', name)
  if (description !== undefined) {
    form.append('description', description)
  }
  return form
}

const fileDownload = {
  id: 3,
  name: 'Cool Game',
  description: null,
  fileId: 11,
  imageId: 12,
  url: null,
  size: 9,
  checksum: CHECKSUM,
  fetchCount: 0,
  agentFileName: null,
  agentFileSize: null,
  filename: 'game.zip',
  imageName: 'cover.png',
  filePath: '/files/old.zip',
  imagePath: '/images/old.png',
}
const linkDownload = {
  ...fileDownload,
  fileId: null,
  url: 'smb://nas/games',
  filename: null,
  filePath: null,
}
const heldFiles = {
  fileId: 11,
  imageId: 12,
  filePath: '/files/old.zip',
  imagePath: '/images/old.png',
}

describe('PUT /general/downloads/:id', () => {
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
    app.register(editDownloadsRoute, { prefix: '/general/downloads' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    createFile.mockReset()
    removeFile.mockReset()
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      fileDownload,
    )
    vi.spyOn(DownloadsRepository.prototype, 'findByName').mockResolvedValue(
      null,
    )
  })

  const put = async (payload: FormData = editForm()) =>
    await app.inject({ method: 'PUT', url: '/general/downloads/3', payload })

  it('should refuse an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'PUT',
      url: '/general/downloads/3',
      payload: editForm({ withFile: true }),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('should need the edit permission and publish the downloads topic', async () => {
    expect(await routeConfigsOf(editDownloadsRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'downloadsEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DOWNLOADS],
        },
      },
    ])
  })

  it('should change the name and description and keep the files', async () => {
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue(heldFiles)
    const removeRowMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const response = await put(
      editForm({ name: '  New Name ', description: ' Patch 2 ' }),
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3, name: 'New Name' })
    expect(editMock).toHaveBeenCalledExactlyOnceWith(3, {
      name: 'New Name',
      description: 'Patch 2',
    })
    expect(createFile).not.toHaveBeenCalled()
    expect(removeFile).not.toHaveBeenCalled()
    expect(removeRowMock).not.toHaveBeenCalled()
  })

  it('should keep the loose file of a download of the agent', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue({
      ...linkDownload,
      agentFileName: 'extra.iso',
      agentFileSize: 99,
    })
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue({ ...heldFiles, fileId: null, filePath: null })

    const response = await put(editForm({ name: 'Renamed' }))

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledExactlyOnceWith(3, {
      name: 'Renamed',
      description: null,
    })
  })

  it('should refuse a loose file in the edit form', async () => {
    const form = editForm()
    form.append('agentFileName', 'extra.iso')
    form.append('agentFileSize', '99')

    const response = await put(form)

    expect(response.statusCode).toBe(400)
  })

  it('should clear the description when the form leaves it out', async () => {
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue(heldFiles)

    await put(editForm())

    expect(editMock).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ description: null }),
    )
  })

  it('should replace the file and image and delete the old ones', async () => {
    createFile
      .mockResolvedValueOnce({
        id: 21,
        filename: 'game.zip',
        filePath: '/files/game.zip',
        size: 9,
        checksum: CHECKSUM.toUpperCase(),
      })
      .mockResolvedValueOnce({
        id: 22,
        filename: 'cover.png',
        filePath: '/images/cover.png',
      })
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue(heldFiles)
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(undefined as never)

    const response = await put(editForm({ withFile: true, withImage: true }))

    expect(response.statusCode).toBe(200)
    expect(createFile).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ fieldname: 'image' }),
      false,
    )
    expect(editMock).toHaveBeenCalledExactlyOnceWith(3, {
      name: 'Cool Game',
      description: null,
      fileId: 21,
      imageId: 22,
      url: null,
      size: 9,
      checksum: CHECKSUM,
      agentFileName: null,
      agentFileSize: null,
    })
    expect(removeFile.mock.calls).toEqual([
      ['/files/old.zip'],
      ['/images/old.png'],
    ])
    expect(removeRowMock.mock.calls).toEqual([[11], [12]])
  })

  it('should turn a file into a link and delete the file', async () => {
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue(heldFiles)
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(undefined as never)

    const response = await put(
      editForm({ url: 'smb://nas/games', size: '5', checksum: CHECKSUM }),
    )

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        fileId: null,
        url: 'smb://nas/games',
        size: 5,
        checksum: CHECKSUM,
        agentFileName: null,
        agentFileSize: null,
      }),
    )
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/old.zip')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(11)
  })

  it('should change the url of a link', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      linkDownload,
    )
    const editMock = vi
      .spyOn(DownloadsRepository.prototype, 'edit')
      .mockResolvedValue({ ...heldFiles, fileId: null, filePath: null })

    const response = await put(editForm({ url: 'https://example.com/b' }))

    expect(response.statusCode).toBe(200)
    expect(editMock).toHaveBeenCalledWith(
      3,
      expect.objectContaining({
        fileId: null,
        url: 'https://example.com/b',
        size: null,
        checksum: null,
      }),
    )
    expect(removeFile).not.toHaveBeenCalled()
  })

  it.each([
    ['both file and url', { withFile: true, url: 'https://example.com/a' }],
    ['a javascript url', { url: 'javascript:alert(1)' }],
    ['a typed size without a url', { size: '5' }],
    ['a file with a typed checksum', { withFile: true, checksum: CHECKSUM }],
  ])('should reject %s', async (_name, options) => {
    const editMock = vi.spyOn(DownloadsRepository.prototype, 'edit')

    const response = await put(editForm(options))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadSourceInvalid')
    expect(createFile).not.toHaveBeenCalled()
    expect(editMock).not.toHaveBeenCalled()
  })

  it('should reject a link without its url, as it has no file to keep', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      linkDownload,
    )
    const editMock = vi.spyOn(DownloadsRepository.prototype, 'edit')

    const response = await put(editForm())

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadSourceInvalid')
    expect(editMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a zip', 'cover.zip', 'application/zip'],
    ['an svg that claims to be a png', 'cover.svg', 'image/png'],
    ['a png extension with a text type', 'cover.png', 'text/plain'],
  ])(
    'should refuse %s as the new image before storing anything',
    async (_name, filename, type) => {
      const editMock = vi.spyOn(DownloadsRepository.prototype, 'edit')
      const form = editForm()
      form.set('image', new Blob(['bytes'], { type }), filename)

      const response = await app.inject({
        method: 'PUT',
        url: '/general/downloads/3',
        payload: form,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('orderImageType')
      expect(createFile).not.toHaveBeenCalled()
      expect(editMock).not.toHaveBeenCalled()
    },
  )

  it('should reject a name another download holds', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findByName').mockResolvedValue({
      ...fileDownload,
      id: 4,
    })
    const editMock = vi.spyOn(DownloadsRepository.prototype, 'edit')

    const response = await put()

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadNameTaken')
    expect(editMock).not.toHaveBeenCalled()
  })

  it('should keep its own name', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findByName').mockResolvedValue(
      fileDownload,
    )
    vi.spyOn(DownloadsRepository.prototype, 'edit').mockResolvedValue(heldFiles)

    const response = await put()

    expect(response.statusCode).toBe(200)
  })

  it('should answer 404 for an unknown download', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await put(editForm({ withImage: true }))

    expect(response.statusCode).toBe(404)
    expect(createFile).not.toHaveBeenCalled()
  })

  it('should delete the new image when the download was deleted meanwhile', async () => {
    createFile.mockResolvedValueOnce({
      id: 22,
      filename: 'cover.png',
      filePath: '/images/cover.png',
    })
    vi.spyOn(DownloadsRepository.prototype, 'edit').mockResolvedValue(null)
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(undefined as never)

    const response = await put(editForm({ withImage: true }))

    expect(response.statusCode).toBe(404)
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(22)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/images/cover.png')
  })

  it('should delete the new image and answer the taken name when the edit hits the index', async () => {
    createFile.mockResolvedValueOnce({
      id: 22,
      filename: 'cover.png',
      filePath: '/images/cover.png',
    })
    vi.spyOn(DownloadsRepository.prototype, 'edit').mockRejectedValue(
      Object.assign(
        new Error("Duplicate entry 'x' for key 'downloads_name_unique'"),
        { code: 'ER_DUP_ENTRY' },
      ),
    )
    const removeRowMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(undefined as never)

    const response = await put(editForm({ withImage: true }))

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadNameTaken')
    expect(removeRowMock).toHaveBeenCalledExactlyOnceWith(22)
  })
})
