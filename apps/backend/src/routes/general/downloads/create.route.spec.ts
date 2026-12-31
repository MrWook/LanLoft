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
import DownloadsRepository from '../../../db/repository/Downloads'
import DownloadCategoriesRepository from '../../../db/repository/DownloadCategories'
import GamesRepository from '../../../db/repository/Games'
import FilesRepository from '../../../db/repository/Files'
import DownloadAgentState from '../../../helper/DownloadAgentState'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerMultipart from '../../../../tests/setup/registerMultipart'
import createDownloadsRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import type { CreateDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/createDownloads.schema'

const CHECKSUM = 'a'.repeat(64)

function createForm({
  withFile = true,
  withImage = true,
  withName = true,
  name = 'Cool Game',
  description,
  url,
  size,
  checksum,
  agentFileName,
  agentFileSize,
  categoryId,
  gameName,
  isMustHave,
}: {
  withFile?: boolean
  withImage?: boolean
  withName?: boolean
  name?: string
  description?: string
  url?: string
  size?: string
  checksum?: string
  agentFileName?: string
  agentFileSize?: string
  categoryId?: string
  gameName?: string
  isMustHave?: string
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
  if (agentFileName !== undefined) {
    form.append('agentFileName', agentFileName)
  }
  if (agentFileSize !== undefined) {
    form.append('agentFileSize', agentFileSize)
  }
  if (categoryId !== undefined) {
    form.append('categoryId', categoryId)
  }
  if (gameName !== undefined) {
    form.append('gameName', gameName)
  }
  if (isMustHave !== undefined) {
    form.append('isMustHave', isMustHave)
  }
  if (withImage) {
    form.append(
      'image',
      new Blob(['png-bytes'], { type: 'image/png' }),
      'cover.png',
    )
  }
  if (withName) {
    form.append('name', name)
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
  url: null,
  size: null,
  checksum: null,
  fetchCount: 0,
  agentFileName: null,
  agentFileSize: null,
  categoryId: null,
  gameName: null,
  isMustHave: false,
}

describe('POST /general/downloads', () => {
  // One app for all tests: ajvFilePlugin rewrites the `isFile` schemas it compiles into plain
  // strings, and the route schema is a module-level object, so a second app would reject every file
  const createFile = vi.fn()
  const removeFile = vi.fn()
  let app: FastifyInstance

  beforeAll(async () => {
    app = await setupFastify()
    app.decorate('config', createTestConfig())
    await registerMultipart(app)
    app.decorate('createFile', createFile)
    app.decorate('removeFile', removeFile)
    app.decorate('downloadAgent', new DownloadAgentState())
    app.register(createDownloadsRoute, { prefix: '/general/downloads' })
    await app.ready()
  })

  afterAll(async () => {
    await app.close()
  })

  beforeEach(() => {
    vi.spyOn(DownloadsRepository.prototype, 'findByName').mockResolvedValue(
      null,
    )
  })

  const mockStoredFiles = () => {
    createFile
      .mockResolvedValueOnce({
        id: 11,
        filename: 'game.zip',
        filePath: '/files/game.zip',
        size: 9,
        checksum: CHECKSUM.toUpperCase(),
      })
      .mockResolvedValueOnce({
        id: 12,
        filename: 'cover.png',
        filePath: '/images/cover.png',
      })
  }

  it('should refuse an upload that does not fit before storing it', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(),
      headers: { 'content-length': '1000000000000000' },
    })

    expect(response.statusCode).toBe(507)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.storageFull)
    expect(createFile).not.toHaveBeenCalled()
  })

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
    const [filePart] = createFile.mock.calls[0] as [MultipartFile]
    const [imagePart] = createFile.mock.calls[1] as [MultipartFile]
    expect((await filePart.toBuffer()).toString()).toBe('zip-bytes')
    expect((await imagePart.toBuffer()).toString()).toBe('png-bytes')

    expect(createMock).toHaveBeenCalledWith({
      fileId: 11,
      imageId: 12,
      name: 'Cool Game',
      description: null,
      url: null,
      size: 9,
      checksum: CHECKSUM,
      agentFileName: null,
      agentFileSize: null,
      categoryId: null,
      gameName: null,
      isMustHave: false,
    })
  })

  it('stores category, game and must-have', async () => {
    mockStoredFiles()
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'exists',
    ).mockResolvedValue(true)
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue({
      name: 'Quake',
      gamedigId: null,
      etiId: null,
    })
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue(createdDownload)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({
        categoryId: '4',
        gameName: 'Quake',
        isMustHave: 'true',
      }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        categoryId: 4,
        gameName: 'Quake',
        isMustHave: true,
      }),
    )
  })

  it('refuses an unknown category with 400 downloadCategoryInvalid', async () => {
    vi.spyOn(
      DownloadCategoriesRepository.prototype,
      'exists',
    ).mockResolvedValue(false)
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ categoryId: '99' }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.downloadCategoryInvalid,
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('refuses an unknown game with 400 downloadGameInvalid', async () => {
    vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue(null)
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ gameName: 'Nope' }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.downloadGameInvalid)
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should create a link download with the typed size', async () => {
    createFile.mockResolvedValueOnce({
      id: 12,
      filename: 'cover.png',
      filePath: '/images/cover.png',
    })
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue({ ...createdDownload, fileId: null })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({
        withFile: false,
        url: 'smb://nas/games',
        size: '1610612736',
        checksum: CHECKSUM.toUpperCase(),
      }),
    })

    expect(response.statusCode).toBe(200)
    expect(response.json<CreateDownloadsPayloadSchema>().filename).toBeNull()
    expect(createFile).toHaveBeenCalledOnce()
    expect(createMock).toHaveBeenCalledWith({
      fileId: null,
      imageId: 12,
      name: 'Cool Game',
      description: null,
      url: 'smb://nas/games',
      size: 1610612736,
      checksum: CHECKSUM,
      agentFileName: null,
      agentFileSize: null,
      categoryId: null,
      gameName: null,
      isMustHave: false,
    })
  })

  describe('a loose file of the agent', () => {
    const reportLooseFile = () => {
      app.downloadAgent.receive({
        roles: ['downloads'],
        publicUrl: 'http://192.168.0.5:8080',
        downloads: [],
        looseFiles: [{ name: 'extra.iso', size: 99 }],
        freeBytes: 1,
      })
    }

    it('should publish a loose file as a download of kind agent', async () => {
      reportLooseFile()
      createFile.mockResolvedValueOnce({
        id: 12,
        filename: 'cover.png',
        filePath: '/images/cover.png',
      })
      const createMock = vi
        .spyOn(DownloadsRepository.prototype, 'create')
        .mockResolvedValue({ ...createdDownload, fileId: null })

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({
          withFile: false,
          agentFileName: 'extra.iso',
          agentFileSize: '99',
        }),
      })

      expect(response.statusCode).toBe(200)
      expect(response.json<CreateDownloadsPayloadSchema>().filename).toBeNull()
      expect(createFile).toHaveBeenCalledOnce()
      expect(createMock).toHaveBeenCalledWith({
        fileId: null,
        imageId: 12,
        name: 'Cool Game',
        description: null,
        url: null,
        size: 99,
        checksum: null,
        agentFileName: 'extra.iso',
        agentFileSize: 99,
        categoryId: null,
        gameName: null,
        isMustHave: false,
      })
    })

    it('should refuse a loose file the agent does not report', async () => {
      reportLooseFile()

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({
          withFile: false,
          agentFileName: 'other.iso',
          agentFileSize: '99',
        }),
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.downloadAgentFileMissing,
      )
      expect(createFile).not.toHaveBeenCalled()
    })

    it('should refuse a loose file whose size differs from the report', async () => {
      reportLooseFile()

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({
          withFile: false,
          agentFileName: 'extra.iso',
          agentFileSize: '98',
        }),
      })

      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.downloadAgentFileMissing,
      )
    })

    it.each([
      ['an upload', { withFile: true }],
      ['a link', { withFile: false, url: 'https://example.com/a.zip' }],
      ['a checksum', { withFile: false, checksum: 'a'.repeat(64) }],
      ['no size', { withFile: false, agentFileSize: undefined }],
      ['a size that is no number', { withFile: false, agentFileSize: '9x' }],
    ])('should refuse a loose file together with %s', async (_label, extra) => {
      reportLooseFile()

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({
          agentFileName: 'extra.iso',
          agentFileSize: '99',
          ...extra,
        }),
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(
        ErrorCodes.downloadSourceInvalid,
      )
      expect(createFile).not.toHaveBeenCalled()
    })
  })

  it('should store no size and checksum for a link without them', async () => {
    createFile.mockResolvedValueOnce({
      id: 12,
      filename: 'cover.png',
      filePath: '/images/cover.png',
    })
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue({ ...createdDownload, fileId: null })

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({
        withFile: false,
        url: 'https://example.com/a.zip',
        size: '',
        checksum: '',
      }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ size: null, checksum: null }),
    )
  })

  it.each([
    ['both file and url', { url: 'https://example.com/a.zip' }],
    ['neither file nor url', { withFile: false }],
    ['a javascript url', { withFile: false, url: 'javascript:alert(1)' }],
    ['a data url', { withFile: false, url: 'data:text/html,x' }],
    [
      'a checksum that is not 64 hex chars',
      { withFile: false, url: 'https://example.com/a.zip', checksum: 'abc' },
    ],
    [
      'a size that is not a whole number',
      { withFile: false, url: 'https://example.com/a.zip', size: '1.5' },
    ],
    // the size and checksum of a file are computed, a typed one would be dropped without a word
    ['a file with a typed size', { size: '5' }],
    ['a file with a typed checksum', { checksum: CHECKSUM }],
    [
      'a file with a typed size and checksum',
      { size: '5', checksum: CHECKSUM },
    ],
  ])('should reject %s', async (_name, options) => {
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(options),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadSourceInvalid')
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should accept a file with an empty size and checksum, as the form sends empty fields', async () => {
    mockStoredFiles()
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue(createdDownload)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ size: ' ', checksum: '' }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ size: 9, checksum: CHECKSUM }),
    )
  })

  it('should reject a link longer than the url column before storing anything', async () => {
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')
    const url = `https://example.com/${'a'.repeat(2048)}`

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withFile: false, url }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      'body/url/value must NOT have more than 2048 characters',
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should accept a link of exactly 2048 characters', async () => {
    createFile.mockResolvedValueOnce({
      id: 12,
      filename: 'cover.png',
      filePath: '/images/cover.png',
    })
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue({ ...createdDownload, fileId: null })
    const prefix = 'https://example.com/'
    const url = prefix + 'a'.repeat(2048 - prefix.length)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withFile: false, url }),
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(expect.objectContaining({ url }))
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
    expect(response.json<ErrorBody>().message).toBe(
      "body must have required property 'image'",
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['a zip', 'cover.zip', 'application/zip'],
    ['an svg that claims to be a png', 'cover.svg', 'image/png'],
    ['a png extension with a text type', 'cover.png', 'text/plain'],
  ])(
    'should refuse %s as the image before storing anything',
    async (_name, filename, type) => {
      const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')
      const form = createForm()
      form.set('image', new Blob(['bytes'], { type }), filename)

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: form,
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe('orderImageType')
      expect(createFile).not.toHaveBeenCalled()
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it('should reject a request without a name', async () => {
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ withName: false }),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toBe(
      "body must have required property 'name'",
    )
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    ['an empty', '', 'must NOT have fewer than 1 characters'],
    ['a blank', '  ', 'must match pattern "\\S"'],
    ['an overlong', 'a'.repeat(192), 'must NOT have more than 191 characters'],
  ])(
    'should reject %s name before storing anything',
    async (_kind, name, message) => {
      const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({ name }),
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().message).toBe(
        `body/name/value ${message}`,
      )
      expect(createFile).not.toHaveBeenCalled()
      expect(createMock).not.toHaveBeenCalled()
    },
  )

  it('should store the trimmed name of the download', async () => {
    mockStoredFiles()
    const findByNameMock = vi
      .spyOn(DownloadsRepository.prototype, 'findByName')
      .mockResolvedValue(null)
    const createMock = vi
      .spyOn(DownloadsRepository.prototype, 'create')
      .mockResolvedValue(createdDownload)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm({ name: ' Cool Game ' }),
    })

    expect(response.statusCode).toBe(200)
    expect(findByNameMock).toHaveBeenCalledWith('Cool Game')
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Cool Game' }),
    )
  })

  it('should refuse a taken name before storing anything', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findByName').mockResolvedValue({
      ...createdDownload,
    })
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadNameTaken')
    expect(createFile).not.toHaveBeenCalled()
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should delete the stored file when the image is refused', async () => {
    createFile
      .mockResolvedValueOnce({
        id: 11,
        filename: 'game.zip',
        filePath: '/files/game.zip',
      })
      .mockRejectedValueOnce(
        app.customErrors.fileAlreadyExists({ origin: 'test' }),
      )
    const removeMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)
    const createMock = vi.spyOn(DownloadsRepository.prototype, 'create')

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('fileAlreadyExists')
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(11)
    expect(removeFile).toHaveBeenCalledExactlyOnceWith('/files/game.zip')
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should delete both stored files when the name was taken meanwhile', async () => {
    mockStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error(
          "Duplicate entry 'Cool Game' for key 'downloads_name_unique'",
        ),
        { code: 'ER_DUP_ENTRY' },
      ),
    )
    const removeMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await app.inject({
      method: 'POST',
      url: '/general/downloads',
      payload: createForm(),
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('downloadNameTaken')
    expect(removeMock.mock.calls).toEqual([[11], [12]])
    expect(removeFile.mock.calls).toEqual([
      ['/files/game.zip'],
      ['/images/cover.png'],
    ])
  })

  it.each([
    [
      'downloads_categoryId_downloadCategories_id_fkey',
      'downloadCategoryInvalid',
    ],
    ['downloads_gameName_games_name_fkey', 'downloadGameInvalid'],
  ])(
    'answers 400 %s when the category or game is deleted after the check',
    async (foreignKey, code) => {
      mockStoredFiles()
      vi.spyOn(
        DownloadCategoriesRepository.prototype,
        'exists',
      ).mockResolvedValue(true)
      vi.spyOn(GamesRepository.prototype, 'findByName').mockResolvedValue({
        name: 'Quake',
        gamedigId: null,
        etiId: null,
      })
      vi.spyOn(DownloadsRepository.prototype, 'create').mockRejectedValue(
        Object.assign(
          new Error(`Cannot add or update a child row: \`${foreignKey}\``),
          { code: 'ER_NO_REFERENCED_ROW_2' },
        ),
      )
      const removeMock = vi
        .spyOn(FilesRepository.prototype, 'remove')
        .mockResolvedValue(true)
      const response = await app.inject({
        method: 'POST',
        url: '/general/downloads',
        payload: createForm({ categoryId: '4', gameName: 'Quake' }),
      })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
      expect(removeMock).toHaveBeenCalled()
    },
  )
})
