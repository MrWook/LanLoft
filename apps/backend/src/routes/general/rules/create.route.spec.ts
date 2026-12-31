import { describe, expect, it, vi } from 'vitest'
import ListsRepository from '../../../db/repository/List'
import { ListTypes } from '../../../db/schema/independent/list'
import { RULE_TEXT_MAX_LENGTH } from '@repo/shared/src/api/general/rules/createRule.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createRuleRoute from './create.route'

describe('POST /general/rules', () => {
  it('should create a rule entry and return its id', async () => {
    const createMock = vi
      .spyOn(ListsRepository.prototype, 'create')
      .mockResolvedValue({ id: 3 })

    const app = await setupFastify()
    app.register(createRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'POST',
      url: '/general/rules',
      payload: { language: 'en', text: 'No cheating' },
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 3 })
    expect(createMock).toHaveBeenCalledWith({
      language: 'en',
      text: 'No cheating',
      type: ListTypes.RULE,
    })
  })

  it('should always store the entry as a rule, even if another type is sent', async () => {
    const createMock = vi
      .spyOn(ListsRepository.prototype, 'create')
      .mockResolvedValue({ id: 4 })

    const app = await setupFastify()
    app.register(createRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'POST',
      url: '/general/rules',
      payload: { language: 'de', text: 'Kein Cheaten', type: ListTypes.GAME },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith({
      language: 'de',
      text: 'Kein Cheaten',
      type: ListTypes.RULE,
    })
  })

  it('should reject a body without text', async () => {
    const createMock = vi.spyOn(ListsRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'POST',
      url: '/general/rules',
      payload: { language: 'en' },
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it.each([
    [
      'a text longer than its column',
      { language: 'en', text: 'a'.repeat(RULE_TEXT_MAX_LENGTH + 1) },
    ],
    ['an unknown language', { language: 'fr', text: 'No cheating' }],
  ])('should refuse %s', async (_, payload) => {
    const createMock = vi.spyOn(ListsRepository.prototype, 'create')

    const app = await setupFastify()
    app.register(createRuleRoute, { prefix: '/general/rules' })
    const response = await app.inject({
      method: 'POST',
      url: '/general/rules',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })
})
