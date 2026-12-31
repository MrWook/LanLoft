import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { MultipartFile } from '@fastify/multipart'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin from './createFile'

const createPart = (filename: string, content: string) =>
  ({
    filename,
    toBuffer: async () => Buffer.from(content),
  }) as MultipartFile

describe('createFile plugin', () => {
  let publicPath: string

  const setupApp = async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ publicPath }))
    await app.register(createFilePlugin)
    return app
  }

  beforeEach(() => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    publicPath = path.join(tempDir, 'public')
    fs.mkdirSync(path.join(publicPath, 'files'), { recursive: true })
    fs.mkdirSync(path.join(publicPath, 'images'), { recursive: true })
  })

  afterEach(() => {
    fs.rmSync(path.dirname(publicPath), { recursive: true, force: true })
  })

  it('should write the file with a slugified name and store it', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 4, name: 'Map-Pack.zip', filePath: '' })
    const app = await setupApp()

    const result = await app.createFile(createPart('Map Pack.zip', 'zip'))

    expect(result).toEqual({
      id: 4,
      filename: 'Map-Pack.zip',
      filePath: '/files/Map-Pack.zip',
    })
    expect(createMock).toHaveBeenCalledWith({
      name: 'Map-Pack.zip',
      filePath: '/files/Map-Pack.zip',
    })
    expect(
      fs.readFileSync(path.join(publicPath, 'files', 'Map-Pack.zip'), 'utf8'),
    ).toBe('zip')
  })

  it('should write images into the images folder', async () => {
    const createMock = vi
      .spyOn(FilesRepository.prototype, 'create')
      .mockResolvedValue({ id: 5, name: 'cover.png', filePath: '' })
    const app = await setupApp()

    await app.createFile(createPart('cover.png', 'png'), false)

    expect(createMock).toHaveBeenCalledWith({
      name: 'cover.png',
      filePath: '/images/cover.png',
    })
    expect(fs.existsSync(path.join(publicPath, 'images', 'cover.png'))).toBe(
      true,
    )
    expect(fs.existsSync(path.join(publicPath, 'files', 'cover.png'))).toBe(
      false,
    )
  })

  it('should refuse to overwrite an existing file', async () => {
    const createMock = vi.spyOn(FilesRepository.prototype, 'create')
    const existingFile = path.join(publicPath, 'files', 'Map-Pack.zip')
    fs.writeFileSync(existingFile, 'original')
    const app = await setupApp()

    await expect(
      app.createFile(createPart('Map Pack.zip', 'new')),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'fileAlreadyExists',
    })
    expect(createMock).not.toHaveBeenCalled()
    expect(fs.readFileSync(existingFile, 'utf8')).toBe('original')
  })

  it('should not leave the file on disk when the database insert fails', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockRejectedValue(
      new Error('Database error'),
    )
    const app = await setupApp()

    await expect(
      app.createFile(createPart('Map Pack.zip', 'zip')),
    ).rejects.toThrow('Database error')
    expect(fs.existsSync(path.join(publicPath, 'files', 'Map-Pack.zip'))).toBe(
      false,
    )
  })

  it('should resolve and remove a stored file path inside the public folder', async () => {
    const storedFile = path.join(publicPath, 'files', 'old.zip')
    fs.writeFileSync(storedFile, 'zip')
    const app = await setupApp()

    expect(app.resolvePublicFile('/files/old.zip')).toBe(storedFile)
    app.removeFile('/files/old.zip')
    expect(fs.existsSync(storedFile)).toBe(false)
    // removing an already missing file is not an error
    expect(() => {
      app.removeFile('/files/old.zip')
    }).not.toThrow()
  })
})
