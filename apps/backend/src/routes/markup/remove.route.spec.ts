import { beforeEach, describe, expect, it, vi } from 'vitest'
import MarkupContentRepository from '../../db/repository/MarkupContent'
import setupFastify from '../../../tests/setup/setupFastify'
import { removeUnusedMarkupImages } from '../../services/markup/markupImages'
import removeMarkupRoute from './remove.route'

vi.mock('../../services/markup/markupImages', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('../../services/markup/markupImages')
  >()),
  removeUnusedMarkupImages: vi.fn(),
}))

describe('DELETE /markup/:id', () => {
  beforeEach(() => {
    vi.spyOn(MarkupContentRepository.prototype, 'findById').mockResolvedValue({
      id: 4,
      name: 'home',
      language: 'de',
      content: '![](/public/images/a.png)',
      version: 0,
    })
  })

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
    // its images go once the row did, unless another text names them
    expect(removeUnusedMarkupImages).toHaveBeenCalledExactlyOnceWith(
      expect.anything(),
      new Set(['/images/a.png']),
    )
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
    expect(removeUnusedMarkupImages).not.toHaveBeenCalled()
  })
})
