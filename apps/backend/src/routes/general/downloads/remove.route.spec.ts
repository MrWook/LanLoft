import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import FilesRepository from '../../../db/repository/Files'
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

  it('should delete file and image from disk and remove all database rows', async () => {
    writeStoredFiles()
    const findByIdMock = vi
      .spyOn(DownloadsRepository.prototype, 'findById')
      .mockResolvedValue(download)
    const removeDownloadMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(true)
    const removeFileMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(3)
    expect(fs.existsSync(storedFile)).toBe(false)
    expect(fs.existsSync(storedImage)).toBe(false)
    expect(removeDownloadMock).toHaveBeenCalledWith(3)
    expect(removeFileMock).toHaveBeenCalledTimes(2)
    expect(removeFileMock).toHaveBeenNthCalledWith(1, 11)
    expect(removeFileMock).toHaveBeenNthCalledWith(2, 12)
    // downloads.fileId/imageId reference files with ON DELETE RESTRICT,
    // so the downloads row has to go first
    expect(removeDownloadMock.mock.invocationCallOrder[0]).toBeLessThan(
      removeFileMock.mock.invocationCallOrder[0],
    )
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
    const removeDownloadMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(true)
    const removeFileMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(false)
    expect(removeDownloadMock).toHaveBeenCalledWith(3)
    expect(removeFileMock).toHaveBeenCalledExactlyOnceWith(12)
  })

  it('should remove nothing when the download does not exist', async () => {
    writeStoredFiles()
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(null)
    const removeDownloadMock = vi.spyOn(DownloadsRepository.prototype, 'remove')
    const removeFileMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(fs.existsSync(storedFile)).toBe(true)
    expect(fs.existsSync(storedImage)).toBe(true)
    expect(removeDownloadMock).not.toHaveBeenCalled()
    expect(removeFileMock).not.toHaveBeenCalled()
  })

  it('should still remove the database rows when the files are already gone from disk', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findById').mockResolvedValue(
      download,
    )
    const removeDownloadMock = vi
      .spyOn(DownloadsRepository.prototype, 'remove')
      .mockResolvedValue(true)
    const removeFileMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await createApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/downloads/3',
    })

    expect(response.statusCode).toBe(200)
    expect(removeDownloadMock).toHaveBeenCalledWith(3)
    expect(removeFileMock).toHaveBeenCalledWith(11)
    expect(removeFileMock).toHaveBeenCalledWith(12)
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
