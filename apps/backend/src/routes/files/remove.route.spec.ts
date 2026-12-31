import { describe, expect, it, vi } from 'vitest'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import removeFileRoute from './remove.route'

// Only the not-found and validation paths are covered on purpose: the stored
// `filePath` is "/files/<name>" and this route passes it straight to fs.rmSync,
// so the happy path throws ENOENT in production and never removes the DB row
// (apps/backend/REVIEW.md #2). A happy-path test would have to enshrine that bug.
describe('DELETE /files/:id', () => {
  it('should do nothing when the file does not exist', async () => {
    const findByIdMock = vi
      .spyOn(FilesRepository.prototype, 'findById')
      .mockResolvedValue(null)
    const removeMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeFileRoute, { prefix: '/files' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/5',
    })

    expect(response.statusCode).toBe(200)
    expect(findByIdMock).toHaveBeenCalledWith(5)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should reject a non-numeric id', async () => {
    const findByIdMock = vi.spyOn(FilesRepository.prototype, 'findById')
    const removeMock = vi.spyOn(FilesRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeFileRoute, { prefix: '/files' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/files/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(findByIdMock).not.toHaveBeenCalled()
    expect(removeMock).not.toHaveBeenCalled()
  })
})
