import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import createTestConfig from '../../../tests/setup/createTestConfig'
import createFilePlugin from '../../fastify/plugins/createFile'
import removeFileRoute from './remove.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('DELETE /files/:id', () => {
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
    app.register(removeFileRoute, { prefix: '/files' })
    return app
  }

  it('should delete the file from disk and remove the database row', async () => {
    const storedFile = path.join(publicPath, 'files', 'banner.png')
    fs.writeFileSync(storedFile, 'png-bytes')
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue({
      id: 5,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })
    const removeMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(200)
    expect(fs.existsSync(storedFile)).toBe(false)
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('should still remove the database row when the file is already gone from disk', async () => {
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue({
      id: 5,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })
    const removeMock = vi
      .spyOn(FilesRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('should answer 404 when another request removed the row since the read', async () => {
    const storedFile = path.join(publicPath, 'files', 'banner.png')
    fs.writeFileSync(storedFile, 'png-bytes')
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue({
      id: 5,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })
    vi.spyOn(FilesRepository.prototype, 'remove').mockResolvedValue(false)
    const app = await setupApp()

    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(404)
    expect(fs.existsSync(storedFile)).toBe(true)
  })

  it('should keep the file on disk and answer fileInUse when a download still uses it', async () => {
    const storedFile = path.join(publicPath, 'files', 'banner.png')
    fs.writeFileSync(storedFile, 'png-bytes')
    vi.spyOn(FilesRepository.prototype, 'findById').mockResolvedValue({
      id: 5,
      name: 'banner.png',
      filePath: '/files/banner.png',
    })
    vi.spyOn(FilesRepository.prototype, 'remove').mockRejectedValue(
      Object.assign(
        new Error(
          'Cannot delete or update a parent row: a foreign key constraint fails',
        ),
        { code: 'ER_ROW_IS_REFERENCED_2' },
      ),
    )

    const app = await setupApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('fileInUse')
    expect(fs.existsSync(storedFile)).toBe(true)
  })

  it('should answer 404 when the file does not exist', async () => {
    const findByIdMock = vi
      .spyOn(FilesRepository.prototype, 'findById')
      .mockResolvedValue(null)
    const removeMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const app = await setupApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(404)
    expect(findByIdMock).toHaveBeenCalledWith(5)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(FilesRepository.prototype, 'findById')
    const removeMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const app = await setupApp()
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
    expect(removeMock).not.toHaveBeenCalled()
  })
})
