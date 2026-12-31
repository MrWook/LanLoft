import { describe, expect, it, vi } from 'vitest'
import ListsRepository from '../../../db/repository/List'
import setupFastify from '../../../../tests/setup/setupFastify'
import removeRuleRoute from './remove.route'

describe('DELETE /general/rules/:id', () => {
  it('should remove the rule entry with the given id', async () => {
    const removeMock = vi
      .spyOn(ListsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(removeRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/rules/5',
    })

    expect(response.statusCode).toBe(200)
    expect(response.body).toBe('')
    expect(removeMock).toHaveBeenCalledWith(5)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(ListsRepository.prototype, 'remove')

    const app = await setupFastify()
    app.register(removeRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/rules/abc',
    })

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an entry that does not exist', async () => {
    vi.spyOn(ListsRepository.prototype, 'remove').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(removeRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'DELETE',
      url: '/general/rules/99',
    })

    expect(response.statusCode).toBe(404)
  })
})
