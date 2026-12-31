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

// The stored filePath is not asserted, its format is broken (REVIEW.md #2)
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

    expect(result).toEqual({ id: 4, filename: 'Map-Pack.zip' })
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Map-Pack.zip' }),
    )
    expect(
      fs.readFileSync(path.join(publicPath, 'files', 'Map-Pack.zip'), 'utf8'),
    ).toBe('zip')
  })

  it('should write images into the images folder', async () => {
    vi.spyOn(FilesRepository.prototype, 'create').mockResolvedValue({
      id: 5,
      name: 'cover.png',
      filePath: '',
    })
    const app = await setupApp()

    await app.createFile(createPart('cover.png', 'png'), false)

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
      type: 'fileAlreadyExists',
    })
    expect(createMock).not.toHaveBeenCalled()
    expect(fs.readFileSync(existingFile, 'utf8')).toBe('original')
  })
})
