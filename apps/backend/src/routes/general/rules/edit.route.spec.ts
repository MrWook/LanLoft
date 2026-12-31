import { describe, expect, it, vi } from 'vitest'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'
import setupFastify from '../../../../tests/setup/setupFastify'
import editRuleRoute from './edit.route'

describe('PUT /general/rules/:id', () => {
  it('should update the rule entry with the given id', async () => {
    const updateMock = vi
      .spyOn(ListsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/5',
      payload: {
        text: 'Be nice',
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, {
      text: 'Be nice',
      language: 'en',
    })
  })

  it('should not change the type of the entry', async () => {
    const updateMock = vi
      .spyOn(ListsRepository.prototype, 'update')
      .mockResolvedValue(true)

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/5',
      payload: {
        type: ListTypes.GAME,
        text: 'Be nice',
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, {
      text: 'Be nice',
      language: 'en',
    })
  })

  it('should reject a non-numeric id', async () => {
    const updateMock = vi.spyOn(ListsRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/abc',
      payload: {
        text: 'Be nice',
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should reject a body without text', async () => {
    const updateMock = vi.spyOn(ListsRepository.prototype, 'update')

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/5',
      payload: { language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for a rule that does not exist', async () => {
    vi.spyOn(ListsRepository.prototype, 'update').mockResolvedValue(false)

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/99',
      payload: { text: 'Be nice', language: 'en' },
    })

    expect(response.statusCode).toBe(404)
  })
})
