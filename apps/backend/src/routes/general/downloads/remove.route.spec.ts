import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createFilePlugin from '../../../fastify/plugins/createFile'
import removeDownloadsRoute from './remove.route'

const download = {
  id: 3,
  name: 'Cool Game',
  description: null,
  fileId: 11,
  imageId: 12,
  filename: 'game.zip',
  imageName: 'cover.png',
  filePath: '/files/game.zip',
  imagePath: '/images/cover.png',
  url: null,
  size: 9,
  checksum: 'a'.repeat(64),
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
    const findByIdMock = vi
      .spyOn(DownloadsRepository.prototype, 'findById')
      .mockResolvedValue(download)
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockImplementation(async () => {
        // The files are still on disk while the rows go
        expect(fs.existsSync(storedFile)).toBe(true)
        expect(fs.existsSync(storedImage)).toBe(true)
        return true
      })

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(3)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3, [11, 12])
    expect(fs.existsSync(storedFile)).toBe(false)
    expect(fs.existsSync(storedImage)).toBe(false)
  })

  it('should keep the files on disk when removing the rows fails', async () => {
    writeStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      download,
    )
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
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue({
      ...download,
      fileId: null,
      filename: null,
      filePath: null,
      url: 'smb://nas/games',
    })
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(false)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3, [12])
  })

  it('should answer 404 and remove nothing when the download does not exist', async () => {
    writeStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(null)
    const removeMock = vi.spyOn(DownloadsRepository.prototype, 'remove')

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(404)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(true)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 and keep the files when the download went in between', async () => {
    writeStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      download,
    )
    vi.spyOn(DownloadsRepository.prototype, 'remove').mockResolvedValue(false)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(404)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(true)
  })

  it('should still answer 200 when the files are already gone from disk', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      download,
    )
    const removeMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(3, [11, 12])
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(DownloadsRepository.prototype, 'findById')

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
  })
})
