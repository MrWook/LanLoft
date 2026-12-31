import { describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import removeMarkupRoute from './remove.route'

describe('DELETE /markup/:id', () => {
  it('should remove the markup content with the given id', async () => {
    const removeMock = vi
      .spyOn(MarkupContentRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/markup/4',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledWith(4)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(MarkupContentRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/markup/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(MarkupContentRepository.prototype, 'remove').mockResolvedValue(
      false,
    )

    const app = await setupFastify()
    app.register(removeMarkupRoute, { prefix: '/markup' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/markup/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
