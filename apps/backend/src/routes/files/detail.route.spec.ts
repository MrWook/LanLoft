import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import pluginStatic from '@fastify/static'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin from '../../fastify/plugins/createFile'
import detailFileRoute from './detail.route'

describe('GET /files/:name', () => {
  let publicPath: string

  beforeEach(() => {
    publicPath = fs.mkdtempSync(path.join(os.tmpdir(), 'lanloft-'))
    fs.mkdirSync(path.join(publicPath, 'files'))
  })

  afterEach(() => {
    fs.rmSync(publicPath, { recursive: true, force: true })
  })

  const setupApp = async () => {
    const app = await setupFastify()
    app.decorate('config', createTestConfig({ uploadPath: publicPath }))
    await app.register(createFilePlugin)
    await app.register(pluginStatic, { root: publicPath, serve: false })
    app.register(detailFileRoute, { prefix: '/files' })
    return app
  }

  it('should send the stored file', async () => {
    fs.writeFileSync(path.join(publicPath, 'files', 'banner.png'), 'png-bytes')
    vi.spyOn(FilesRepository.prototype, 'findByName').mockResolvedValue({
      id: 1,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/files/banner.png',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('png-bytes')
  })

  it('should return 404 when no file with that name exists', async () => {
    const findByNameMock = vi
      .spyOn(FilesRepository.prototype, 'findByName')
      .mockResolvedValue(null)

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/files/missing.png',
    })

    expect(response.statusCode).toBe(404)
    expect(findByNameMock).toHaveBeenCalledWith('missing.png')
  })

  it('should return 404 when the file is missing on disk', async () => {
    vi.spyOn(FilesRepository.prototype, 'findByName').mockResolvedValue({
      id: 1,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })

    const app = await setupApp()
    const response = await app.inject({
      method: 'GET',
      url: '/files/banner.png',
    })

    expect(response.statusCode).toBe(404)
  })
})
