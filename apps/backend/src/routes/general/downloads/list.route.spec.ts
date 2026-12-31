import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadsRepository from '../../../db/repository/Downloads'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import createFilePlugin from '../../../fastify/plugins/createFile'
import listDownloadsRoute from './list.route'
import type { ListDownloadsPayloadSchema } from '@repo/shared/src/api/general/downloads/listDownloads.schema'

const createDownload = (id: number, filename: string) => ({
  id,
  name: `Download ${id}`,
  description: `Description ${id}`,
  fileId: id * 10,
  imageId: id * 10 + 1,
  filename,
  imageName: 'image.png',
  filePath: `/files/${filename}`,
  imagePath: '/images/image.png',
  url: null,
  size: 3,
  checksum: 'a'.repeat(64),
})

describe('GET /general/downloads/list', () => {
  let publicPath: string

  beforeEach(() => {
    publicPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    fs.mkdirSync(path.join(publicPath, 'files'))
  })

  afterEach(() => {
    fs.rmSync(publicPath, { recursive: true, force: true })
  })

  async function createApp() {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath: publicPath }))
    await app.register(createFilePlugin)
    app.register(listDownloadsRoute, { prefix: '/list' })
    return app
  }

  it('should return the downloads with the size of their file', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'file.zip'), 'zip-bytes')
    const findAllMock = vi
      .spyOn(DownloadsRepository.prototype, 'findAll')
      .mockResolvedValue([createDownload(1, 'file.zip')])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        id: 1,
        name: 'Download 1',
        description: 'Description 1',
        filename: 'file.zip',
        imageName: 'image.png',
        filePath: '/files/file.zip',
        imagePath: '/images/image.png',
        fileSize: 'zip-bytes'.length,
        url: null,
        size: 3,
        checksum: 'a'.repeat(64),
      },
    ])
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('should return no size for a file that is missing on the disk', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'present.zip'), 'zip')
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      createDownload(1, 'missing.zip'),
      createDownload(2, 'present.zip'),
    ])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<{ name: string; fileSize: number | null }[]>()
    expect(payload.map(({ name, fileSize }) => ({ name, fileSize }))).toEqual([
      { name: 'Download 1', fileSize: null },
      { name: 'Download 2', fileSize: 3 },
    ])
  })

  it('should return a link download without a file', async () => {
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      {
        ...createDownload(1, 'x'),
        fileId: null,
        filename: null,
        filePath: null,
        url: 'smb://nas/games',
        size: null,
        checksum: null,
      },
    ])

    const app = await createApp()
    const response = await app.inject({ method: 'GET', url: '/list' })

    expect(response.statusCode).toBe(200)
    expect(response.json<ListDownloadsPayloadSchema>()[0]).toMatchObject({
      filename: null,
      filePath: null,
      fileSize: null,
      url: 'smb://nas/games',
      size: null,
      checksum: null,
    })
  })

  it('should return no description for a download without one', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'file.zip'), 'zip')
    vi.spyOn(DownloadsRepository.prototype, 'findAll').mockResolvedValue([
      { ...createDownload(1, 'file.zip'), description: null },
    ])

    const app = await createApp()
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    expect(
      response.json<ListDownloadsPayloadSchema>()[0].description,
    ).toBeNull()
  })
})
