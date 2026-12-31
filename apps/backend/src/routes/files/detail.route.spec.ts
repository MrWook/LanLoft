import { describe, expect, it, vi } from 'vitest'
import FilesRepository from '../../db/repository/Files'
import setupFastify from '../../../tests/setup/setupFastify'
import detailFileRoute from './detail.route'

// Only the not-found path is covered on purpose: the stored `filePath` is
// "/files/<name>" and this route checks it with fs.existsSync as an absolute
// path, so the happy path always 404s in production (apps/backend/REVIEW.md #2).
// A happy-path test would have to enshrine that bug.
describe('GET /files/:name', () => {
  it('should return 404 when no file with that name exists', async () => {
    const findByNameMock = vi
      .spyOn(FilesRepository.prototype, 'findByName')
      .mockResolvedValue(null)

    const app = await setupFastify()
    app.register(detailFileRoute, { prefix: '/files' })
    const response = await app.inject({
      method: 'GET',
      url: '/files/missing.png',
    })

    expect(response.statusCode).toBe(404)
    expect(findByNameMock).toHaveBeenCalledWith('missing.png')
  })
})
