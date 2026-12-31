import { describe, expect, it, vi } from 'vitest'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'
import setupFastify from '../../../../tests/setup/setupFastify'
import editRuleRoute from './edit.route'

describe('PUT /general/rules/:id', () => {
  it('should update the rule entry with the given id', async () => {
    const updateMock = vi
      .spyOn(ListsRepository.prototype, 'update')
      .mockResolvedValue(undefined)

    const app = await setupFastify()
    app.register(editRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'PUT',
      url: '/general/rules/5',
      payload: {
        type: ListTypes.RULE,
        text: 'Be nice',
        language: 'en',
      },
    })

    expect(response.statusCode).toBe(200)
    expect(updateMock).toHaveBeenCalledWith(5, {
      type: ListTypes.RULE,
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
        type: ListTypes.RULE,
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
      payload: { type: ListTypes.RULE, language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
