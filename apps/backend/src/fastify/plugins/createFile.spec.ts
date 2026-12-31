import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable, Writable } from 'node:stream'
import pluginMultipart, { type MultipartFile } from '@fastify/multipart'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin, { type StoredFile } from './createFile'
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_FILES, MAX_UPLOAD_PARTS } from './index'
import type { ErrorBody } from '~/tests/utils/errorBody'

// What the test route answers: the stored file, with the size and checksum only a file gets
type Uploaded = StoredFile & { size?: number; checksum?: string }

interface UploadBody {
  file: MultipartFile
  folder?: { value: string }
}

describe('createFile plugin', () => {
  let uploadPath: string

  // wired like src/fastify/plugins/index.ts, with a route that stores the file it gets, unless told to skip it
  const setupApp = async ({
    fileSize,
    files,
    parts,
  }: { fileSize?: number; files?: number; parts?: number } = {}) => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath }))
    await app.register(createFilePlugin)
    await app.register(pluginMultipart, {
      attachFieldsToBody: true,
      onFile(part) {
        return app.receiveUpload(this, part)
      },
      limits: { fileSize, files, parts },
    })
    app.post('/json', { config: { name: 'json' } }, async () => ({}))
    const schema = { consumes: ['multipart/form-data'] }
    app.post(
      '/upload',
      { schema, config: { name: 'upload' } },
      async (request) => {
        const { file, folder } = request.body as UploadBody
        if (folder?.value === 'none') {
          return {}
        }
        return folder?.value === 'images'
          ? app.createFile(file, false)
          : app.createFile(file)
      },
    )
    return app
  }

  const upload = (
    app: Awaited<ReturnType<typeof setupApp>>,
    filename: string,
    content: string,
    folder?: string,
  ) => {
    const form = new FormData()
    if (folder) {
      form.append('folder', folder)
    }
    form.append('file', new Blob([content]), filename)
    return app.inject({ method: 'POST', url: '/upload', payload: form })
  }

  // A multipart body of `size` bytes, streamed from one reused chunk with its length declared, so a spec sends a file
  // of several GiB without holding it in memory
  const uploadStream = (
    app: Awaited<ReturnType<typeof setupApp>>,
    filename: string,
    size: number,
  ) => {
    const boundary = 'lanloft-boundary'
    const head = Buffer.from(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
        'Content-Type: application/octet-stream\r\n\r\n',
    )
    const tail = Buffer.from(`\r\n--${boundary}--\r\n`)
    const chunk = Buffer.alloc(4 * 1024 * 1024, 'x')
    async function* body() {
      yield head
      for (let sent = 0; sent < size; sent += chunk.length) {
        yield sent + chunk.length <= size
          ? chunk
          : chunk.subarray(0, size - sent)
      }
      yield tail
    }
    return app.inject({
      method: 'POST',
      url: '/upload',
      headers: {
        'content-type': `multipart/form-data; boundary=${boundary}`,
        'content-length': String(head.length + size + tail.length),
      },
      payload: Readable.from(body(), { objectMode: false }),
    })
  }

  const incomingFiles = () => fs.readdirSync(path.join(uploadPath, '.incoming'))
  // the cleanup runs once the response went out
  const expectNoIncomingFiles = () =>
    vi.waitFor(() => {
      expect(incomingFiles()).toEqual([])
    })

  beforeEach(() => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    uploadPath = path.join(tempDir, 'uploads')
  })

  afterEach(() => {
    fs.rmSync(path.dirname(uploadPath), { recursive: true, force: true })
  })

  it('should tell where the received file of a part lies until the request is answered', async () => {
    const app = await setupApp()
    let content = ''
    app.post(
      '/read',
      { schema: { consumes: ['multipart/form-data'] }, config: { name: 'r' } },
      async (request) => {
        const { file } = request.body as UploadBody
        content = await fs.promises.readFile(
          app.receivedUploadPath(file) ?? '',
          'utf8',
        )
        return {}
      },
    )
    const form = new FormData()
    form.append('file', new Blob(['archive']), 'backup.tar.gz')

    const response = await app.inject({
      method: 'POST',
      url: '/read',
      payload: form,
    })

    expect(response.statusCode).toBe(200)
    expect(content).toBe('archive')
    await expectNoIncomingFiles()
  })

  it('should write the file with a slugified name and store it', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 4, name: 'Map-Pack.zip', filePath: '' })
    const app = await setupApp()

    const response = await upload(app, 'Map Pack.zip', 'zip')

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      id: 4,
      filename: 'Map-Pack.zip',
      filePath: '/files/Map-Pack.zip',
      size: 3,
      // sha-256 of "zip"
      checksum:
        '4a70fe9aa6436e02c2dea340fbd1e352e4ef2d8ce6ca52ad25d4b95471fc8bf2',
    })
    expect(createMock).toHaveBeenCalledWith({
      name: 'Map-Pack.zip',
      filePath: '/files/Map-Pack.zip',
    })
    expect(
      fs.readFileSync(path.join(uploadPath, 'files', 'Map-Pack.zip'), 'utf8'),
    ).toBe('zip')
    await expectNoIncomingFiles()
  })

  it('should write images into the images folder under a suffixed name', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 5, name: '', filePath: '' })
    const app = await setupApp()

    const response = await upload(app, 'cover.png', 'png', 'images')

    // nothing shows the size or checksum of an image, so it is not hashed
    const { filename, ...stored } = response.json<Uploaded>()
    expect(filename).toMatch(/^cover-[0-9a-f]{8}\.png$/)
    expect(stored).toEqual({ id: 5, filePath: `/images/${filename}` })
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      name: filename,
      filePath: `/images/${filename}`,
    })
    expect(fs.existsSync(path.join(uploadPath, 'images', filename))).toBe(true)
    expect(fs.readdirSync(path.join(uploadPath, 'files'))).toEqual([])
  })

  // the browser keeps an image for good, so a new one must not take the path of a deleted one
  it('should store an image again under another name', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 5,
      name: '',
      filePath: '',
    })
    const app = await setupApp()

    const first = await upload(app, 'logo.png', 'first', 'images')
    fs.rmSync(path.join(uploadPath, 'images', first.json<Uploaded>().filename))
    const second = await upload(app, 'logo.png', 'second', 'images')

    expect(second.json<Uploaded>().filename).toMatch(/^logo-[0-9a-f]{8}\.png$/)
    expect(second.json<Uploaded>().filename).not.toBe(
      first.json<Uploaded>().filename,
    )
  })

  it('should cut a long name to its column and keep the extension', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 7, name: '', filePath: '' })
    const app = await setupApp()

    const response = await upload(app, `${'a'.repeat(179)} bbbbbb.zip`, 'zip')

    // "/files/" leaves 184 of the 191 characters, and the cut's dash goes
    const filename = `${'a'.repeat(179)}.zip`
    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({
      name: filename,
      filePath: `/files/${filename}`,
    })
    expect(fs.existsSync(path.join(uploadPath, 'files', filename))).toBe(true)
  })

  it.each(['???', '..', '.'])(
    'should store a file named %s under a generated name',
    async (name) => {
      const createMock = vi
        .spyOn(FilesRepository.prototype, 'create')
        .mockResolvedValue({ id: 6, name: '', filePath: '' })
      const app = await setupApp()

      const response = await upload(app, name, 'zip')

      expect(response.statusCode).toBe(200)
      const { filename } = response.json<Uploaded>()
      expect(filename).toMatch(/^[0-9a-f-]{36}$/)
      expect(createMock).toHaveBeenCalledWith({
        name: filename,
        filePath: `/files/${filename}`,
      })
      expect(
        fs.readFileSync(path.join(uploadPath, 'files', filename), 'utf8'),
      ).toBe('zip')
    },
  )

  // the static route ignores dotfiles, so a stored dotfile could not be downloaded
  it('should drop the leading dots of a name', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 6,
      name: '',
      filePath: '',
    })
    const app = await setupApp()

    const response = await upload(app, '.minecraft.zip', 'zip')

    expect(response.statusCode).toBe(200)
    expect(response.json<Uploaded>().filename).toBe('minecraft.zip')
    expect(fs.existsSync(path.join(uploadPath, 'files', 'minecraft.zip'))).toBe(
      true,
    )
  })

  it('should store an image named only by its extension under a generated name with it', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 6,
      name: '',
      filePath: '',
    })
    const app = await setupApp()

    const response = await upload(app, '.png', 'png', 'images')

    expect(response.statusCode).toBe(200)
    expect(response.json<Uploaded>().filename).toMatch(
      /^[0-9a-f-]{36}-[0-9a-f]{8}\.png$/,
    )
  })

  it('should refuse to overwrite an existing file', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    const app = await setupApp()
    const existingFile = path.join(uploadPath, 'files', 'Map-Pack.zip')
    fs.writeFileSync(existingFile, 'original')

    const response = await upload(app, 'Map Pack.zip', 'new')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('fileAlreadyExists')
    expect(createMock).not.toHaveBeenCalled()
    expect(fs.readFileSync(existingFile, 'utf8')).toBe('original')
    await expectNoIncomingFiles()
  })

  it('should refuse a file whose name the files table holds already, e.g. for an image', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error("Duplicate entry 'logo.png' for key 'files_name_unique'"),
        { code: 'ER_DUP_ENTRY' },
      ),
    )
    const app = await setupApp()

    const response = await upload(app, 'logo.png', 'png')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('fileAlreadyExists')
    expect(fs.existsSync(path.join(uploadPath, 'files', 'logo.png'))).toBe(
      false,
    )
  })

  it('should store an image whose name is on disk already under a suffixed name', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 8, name: '', filePath: '' })
    const app = await setupApp()
    const existingImage = path.join(uploadPath, 'images', 'logo.png')
    fs.writeFileSync(existingImage, 'old')

    const response = await upload(app, 'logo.png', 'new', 'images')

    expect(response.statusCode).toBe(200)
    const { filename, filePath } = response.json<Uploaded>()
    expect(filename).toMatch(/^logo-[0-9a-f]{8}\.png$/)
    expect(filePath).toBe(`/images/${filename}`)
    expect(createMock).toHaveBeenCalledExactlyOnceWith({
      name: filename,
      filePath,
    })
    expect(fs.readFileSync(existingImage, 'utf8')).toBe('old')
    expect(
      fs.readFileSync(path.join(uploadPath, 'images', filename), 'utf8'),
    ).toBe('new')
    await expectNoIncomingFiles()
  })

  it('should store an image whose name the files table holds under a suffixed name', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockRejectedValueOnce(
        Object.assign(
          new Error("Duplicate entry 'logo.png' for key 'files_name_unique'"),
          { code: 'ER_DUP_ENTRY' },
        ),
      )
      .mockResolvedValue({ id: 9, name: '', filePath: '' })
    const app = await setupApp()

    const response = await upload(app, 'logo.png', 'new', 'images')

    expect(response.statusCode).toBe(200)
    const { filename } = response.json<Uploaded>()
    expect(filename).toMatch(/^logo-[0-9a-f]{8}\.png$/)
    expect(createMock).toHaveBeenCalledTimes(2)
    expect(createMock).toHaveBeenLastCalledWith({
      name: filename,
      filePath: `/images/${filename}`,
    })
    expect(fs.readdirSync(path.join(uploadPath, 'images'))).toEqual([filename])
  })

  it('should keep a suffixed image name within its column', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 10, name: '', filePath: '' })
    const app = await setupApp()
    const longName = `${'a'.repeat(179)}.png`
    fs.writeFileSync(path.join(uploadPath, 'images', longName), 'old')

    const response = await upload(app, longName, 'new', 'images')

    const { filename } = response.json<Uploaded>()
    // "/images/" leaves 183 of the 191 characters
    expect(filename).toHaveLength(183)
    expect(filename).toMatch(/^a+-[0-9a-f]{8}\.png$/)
    expect(createMock).toHaveBeenCalledWith({
      name: filename,
      filePath: `/images/${filename}`,
    })
  })

  it('should refuse an image once every suffixed name is taken', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockRejectedValue(
        Object.assign(
          new Error("Duplicate entry for key 'files_name_unique'"),
          {
            code: 'ER_DUP_ENTRY',
          },
        ),
      )
    const app = await setupApp()

    const response = await upload(app, 'logo.png', 'new', 'images')

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('fileAlreadyExists')
    // the first suffixed name and 5 more
    expect(createMock).toHaveBeenCalledTimes(6)
    expect(fs.readdirSync(path.join(uploadPath, 'images'))).toEqual([])
    await expectNoIncomingFiles()
  })

  it('should not leave the file on disk when the database insert fails', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockRejectedValue(
      new Error('Database error'),
    )
    const app = await setupApp()

    const response = await upload(app, 'Map Pack.zip', 'zip')

    expect(response.statusCode).toBe(500)
    expect(fs.existsSync(path.join(uploadPath, 'files', 'Map-Pack.zip'))).toBe(
      false,
    )
    await expectNoIncomingFiles()
  })

  it('should refuse a file above the size limit and keep nothing of it', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    const app = await setupApp({ fileSize: 4 })

    const response = await upload(app, 'big.zip', 'more than four bytes')

    expect(response.statusCode).toBe(413)
    expect(createMock).not.toHaveBeenCalled()
    expect(fs.readdirSync(path.join(uploadPath, 'files'))).toEqual([])
    await expectNoIncomingFiles()
  })

  it('should accept a file of exactly the size limit', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 6,
      name: 'big.zip',
      filePath: '',
    })
    // the limit is a small override, so the spec writes no file of several GiB
    const app = await setupApp({ fileSize: 64 })

    const response = await upload(app, 'big.zip', 'x'.repeat(64))

    expect(response.statusCode).toBe(200)
    expect(response.json<Uploaded>().size).toBe(64)
  })

  it('should allow uploads of 8 GiB, far above the old cap of 131 MB', () => {
    expect(MAX_UPLOAD_BYTES).toBe(8 * 1024 * 1024 * 1024)
    expect(MAX_UPLOAD_BYTES).toBeGreaterThan(131100 * 1000)
  })

  it('should store a file larger than the old cap of 131 MB under the real limit', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 7,
      name: 'maps.zip',
      filePath: '',
    })
    const app = await setupApp({ fileSize: MAX_UPLOAD_BYTES })
    const size = 140 * 1000 * 1000

    const response = await uploadStream(app, 'maps.zip', size)

    expect(response.statusCode).toBe(200)
    expect(response.json<Uploaded>().size).toBe(size)
    expect(fs.statSync(path.join(uploadPath, 'files', 'maps.zip')).size).toBe(
      size,
    )
    await expectNoIncomingFiles()
  })

  it('should refuse a file one byte above 8 GiB under the real limit', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    // the received bytes are only counted instead of written, so the spec puts no 8 GiB onto the disk
    let receivedBytes = 0
    const writeMock = vi.spyOn(fs, 'createWriteStream').mockImplementation(
      () =>
        new Writable({
          write: (chunk: Buffer, _encoding, callback) => {
            receivedBytes += chunk.length
            callback()
          },
        }) as fs.WriteStream,
    )
    const app = await setupApp({ fileSize: MAX_UPLOAD_BYTES })

    const response = await uploadStream(app, 'huge.zip', MAX_UPLOAD_BYTES + 1)

    expect(response.statusCode).toBe(413)
    expect(writeMock).toHaveBeenCalledOnce()
    // the whole limit went through before the file was refused, so no smaller limit cut it short
    expect(receivedBytes).toBe(MAX_UPLOAD_BYTES)
    expect(createMock).not.toHaveBeenCalled()
  }, 120_000)

  it('should refuse a file on a route that takes no multipart before writing it', async () => {
    const app = await setupApp()
    const form = new FormData()
    form.append('file', new Blob(['zip']), 'unwanted.zip')

    const response = await app.inject({
      method: 'POST',
      url: '/json',
      payload: form,
    })

    expect(response.statusCode).toBe(415)
    expect(incomingFiles()).toEqual([])
  })

  it('should refuse more files than a form sends', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    const app = await setupApp({ files: MAX_UPLOAD_FILES })
    const form = new FormData()
    for (let index = 0; index <= MAX_UPLOAD_FILES; index++) {
      form.append(
        `file${index.toString()}`,
        new Blob(['zip']),
        `${index.toString()}.zip`,
      )
    }

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      payload: form,
    })

    expect(response.statusCode).toBe(413)
    expect(createMock).not.toHaveBeenCalled()
    await expectNoIncomingFiles()
  })

  it('should refuse more parts than a form sends', async () => {
    const app = await setupApp({ parts: MAX_UPLOAD_PARTS })
    const form = new FormData()
    for (let index = 0; index <= MAX_UPLOAD_PARTS; index++) {
      form.append(`field${index.toString()}`, 'value')
    }

    const response = await app.inject({
      method: 'POST',
      url: '/upload',
      payload: form,
    })

    expect(response.statusCode).toBe(413)
  })

  it('should delete a received file the route did not store', async () => {
    const app = await setupApp()

    const response = await upload(app, 'unused.zip', 'zip', 'none')

    expect(response.statusCode).toBe(200)
    await expectNoIncomingFiles()
  })

  it('should create the upload folders and empty the incoming one', async () => {
    fs.mkdirSync(path.join(uploadPath, '.incoming'), { recursive: true })
    fs.writeFileSync(path.join(uploadPath, '.incoming', 'left-over'), 'zip')

    await setupApp()

    expect(fs.existsSync(path.join(uploadPath, 'files'))).toBe(true)
    expect(fs.existsSync(path.join(uploadPath, 'images'))).toBe(true)
    expect(incomingFiles()).toEqual([])
  })

  it('should remove the snapshot of a backup that died while it was written', async () => {
    fs.mkdirSync(path.join(uploadPath, '.backup-x', 'files'), {
      recursive: true,
    })
    fs.writeFileSync(
      path.join(uploadPath, '.backup-x', 'files', 'a.zip'),
      'zip',
    )

    await setupApp()

    expect(fs.existsSync(path.join(uploadPath, '.backup-x'))).toBe(false)
  })

  it('should resolve and remove a stored file path inside the upload folder', async () => {
    const app = await setupApp()
    const storedFile = path.join(uploadPath, 'files', 'old.zip')
    fs.writeFileSync(storedFile, 'zip')

    expect(app.resolvePublicFile('/files/old.zip')).toBe(storedFile)
    await app.removeFile('/files/old.zip')
    expect(fs.existsSync(storedFile)).toBe(false)
    // removing an already missing file is not an error
    await expect(app.removeFile('/files/old.zip')).resolves.toBeUndefined()
  })
})
