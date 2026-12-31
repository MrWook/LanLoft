import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createFilePlugin from '../../../fastify/plugins/createFile'
import removeDownloadsRoute from './remove.route'

const held = {
  fileId: 11,
  imageId: 12,
  filePath: '/files/game.zip',
  imagePath: '/images/cover.png',
}

describe('DELETE /general/downloads/:id', () => {
  let publicPath: string
  let storedFile: string
  let storedImage: string

  beforeEach(() => {
    publicPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    storedFile = path.join(publicPath, 'files', 'game.zip')
    storedImage = path.join(publicPath, 'images', 'cover.png')
  })

  afterEach(() => {
    fs.rmSync(publicPath, { recursive: true, force: true })
  })

  function writeStoredFiles() {
    fs.mkdirSync(path.dirname(storedFile), { recursive: true })
    fs.mkdirSync(path.dirname(storedImage), { recursive: true })
    fs.writeFileSync(storedFile, 'zip-bytes')
    fs.writeFileSync(storedImage, 'png-bytes')
  }

  async function createApp() {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath: publicPath }))
    await app.register(createFilePlugin)
    app.register(removeDownloadsRoute, { prefix: '/general/downloads' })
    return app
  }

  it('should remove the rows in one call, then the file and image from disk', async () => {
    writeStoredFiles()
    const findByIdMock = vi.spyOn(DownloadsRepository.prototype, 'findById')
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockImplementation(async () => {
        // The files are still on disk while the rows go
        expect(fs.existsSync(storedFile)).toBe(true)
        expect(fs.existsSync(storedImage)).toBe(true)
        return held
      })

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    // The files come from the locked read inside remove, never from a read before it
    expect(findByIdMock).not.toHaveBeenCalled()
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3)
    expect(fs.existsSync(storedFile)).toBe(false)
    expect(fs.existsSync(storedImage)).toBe(false)
  })

  it('should keep the files on disk when removing the rows fails', async () => {
    writeStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'remove').mockRejectedValue(
      new Error('database down'),
    )

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(500)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(true)
  })

  it('should remove a link download without touching files', async () => {
    writeStoredFiles()
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue({ ...held, fileId: null, filePath: null })

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(false)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('should answer 404 and remove nothing when the download does not exist', async () => {
    writeStoredFiles()
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(null)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(404)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(true)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('should still answer 200 when the files are already gone from disk', async () => {
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(held)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(DownloadsRepository.prototype, 'remove')

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
