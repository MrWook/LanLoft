import { describe, expect, it, vi } from 'vitest'
import ListsRepository from '../../../db/repository/List'
import setupFastify from '../../../../tests/setup/setupFastify'
import listRulesRoute from './list.route'
import { ListTypes } from '../../../db/schema/independent/list'
import type { ListRulesPayloadSchema } from '@repo/shared/src/api/general/rules/listRules.schema'

describe('GET /general/rules/list', () => {
  it('should return rules successfully', async () => {
    const mockRules = [
      {
        id: 1,
        text: 'Text 1',
        language: 'en',
        type: ListTypes.RULE,
        position: 0,
      },
    ]

    const findMock = vi
      .spyOn(ListsRepository.prototype, 'find')
      .mockResolvedValue(mockRules)

    const app = await setupFastify()
    app.register(listRulesRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list?language=en',
    })

    console.log(response.payload)
    expect(response.statusCode).toBe(200)
    const payload = response.json<ListRulesPayloadSchema>()
    console.log(payload)
    expect(payload).toHaveLength(1)
    expect(payload[0].text).toBe('Text 1')
    expect(findMock).toHaveBeenCalledWith('en', ListTypes.RULE)
  })
})
