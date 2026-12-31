import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import pluginMultipart, { type MultipartFile } from '@fastify/multipart'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin from './createFile'
import { MAX_UPLOAD_BYTES } from './index'

interface UploadBody {
  file: MultipartFile
  folder?: { value: string }
}

describe('createFile plugin', () => {
  let uploadPath: string

  // wired like src/fastify/plugins/index.ts, with a route that stores the file it gets, unless told to skip it
  const setupApp = async ({ fileSize }: { fileSize?: number } = {}) => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath }))
    await app.register(createFilePlugin)
    await app.register(pluginMultipart, {
      attachFieldsToBody: true,
      onFile(part) {
        return app.receiveUpload(this, part)
      },
      limits: { fileSize },
    })
    app.post('/upload', { config: { name: 'upload' } }, async (request) => {
      const { file, folder } = request.body as UploadBody
      if (folder?.value === 'none') {
        return {}
      }
      return app.createFile(file, folder?.value !== 'images')
    })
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

  it('should write images into the images folder', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 5, name: 'cover.png', filePath: '' })
    const app = await setupApp()

    await upload(app, 'cover.png', 'png', 'images')

    expect(createMock).toHaveBeenCalledWith({
      name: 'cover.png',
      filePath: '/images/cover.png',
    })
    expect(fs.existsSync(path.join(uploadPath, 'images', 'cover.png'))).toBe(
      true,
    )
    expect(fs.existsSync(path.join(uploadPath, 'files', 'cover.png'))).toBe(
      false,
    )
  })

  it('should refuse to overwrite an existing file', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    const app = await setupApp()
    const existingFile = path.join(uploadPath, 'files', 'Map-Pack.zip')
    fs.writeFileSync(existingFile, 'original')

    const response = await upload(app, 'Map Pack.zip', 'new')

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('fileAlreadyExists')
    expect(createMock).not.toHaveBeenCalled()
    expect(fs.readFileSync(existingFile, 'utf8')).toBe('original')
    await expectNoIncomingFiles()
  })

  it('should refuse a name the files table holds already, e.g. for an image', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockRejectedValue(
      Object.assign(
        new Error("Duplicate entry 'logo.png' for key 'files_name_unique'"),
        { code: 'ER_DUP_ENTRY' },
      ),
    )
    const app = await setupApp()

    const response = await upload(app, 'logo.png', 'png')

    expect(response.statusCode).toBe(400)
    expect(response.json().code).toBe('fileAlreadyExists')
    expect(fs.existsSync(path.join(uploadPath, 'files', 'logo.png'))).toBe(
      false,
    )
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
    expect(response.json().size).toBe(64)
  })

  it('should allow uploads of 8 GiB, far above the old cap of 131 MB', () => {
    expect(MAX_UPLOAD_BYTES).toBe(8 * 1024 * 1024 * 1024)
    expect(MAX_UPLOAD_BYTES).toBeGreaterThan(131100 * 1000)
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

  it('should resolve and remove a stored file path inside the upload folder', async () => {
    const app = await setupApp()
    const storedFile = path.join(uploadPath, 'files', 'old.zip')
    fs.writeFileSync(storedFile, 'zip')

    expect(app.resolvePublicFile('/files/old.zip')).toBe(storedFile)
    app.removeFile('/files/old.zip')
    expect(fs.existsSync(storedFile)).toBe(false)
    // removing an already missing file is not an error
    expect(() => {
      app.removeFile('/files/old.zip')
    }).not.toThrow()
  })
})
