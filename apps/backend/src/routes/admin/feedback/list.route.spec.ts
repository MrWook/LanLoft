import { describe, expect, it, vi } from 'vitest'
import FeedbackRepository from '../../../db/repository/Feedback'
import setupFastify from '../../../../tests/setup/setupFastify'
import listFeedbackRoute from './list.route'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'

describe('GET /admin/feedback/list', () => {
  it('should return feedback entries successfully', async () => {
    vi.spyOn(FeedbackRepository.prototype, 'summary').mockResolvedValue({
      food: { average: null, count: 0 },
      network: { average: null, count: 0 },
      organisation: { average: null, count: 0 },
      overall: { average: null, count: 0 },
    })
    const mockFeedback = [
      {
        id: 1,
        ip: '127.0.0.1',
        feedback: 'Good job!',
        ratingFood: 4,
        ratingNetwork: null,
        ratingOrganisation: null,
        ratingOverall: 5,
        username: 'user1',
        userId: null,
        createdAt: new Date(),
        handledAt: null,
      },
    ]

    const findAllMock = vi
      .spyOn(FeedbackRepository.prototype, 'findAll')
      .mockResolvedValue(mockFeedback)

    const app = await setupFastify()
    app.register(listFeedbackRoute, { prefix: '/list' })
    const response = await app.inject({
      method: 'GET',
      url: '/list',
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json<ListFeedbackPayloadSchema>()
    expect(payload.entries).toHaveLength(1)
    expect(payload.entries[0].id).toBe(1)
    expect(findAllMock).toHaveBeenCalledTimes(1)
  })

  it('should return the ratings and the summary', async () => {
    const summary = {
      food: { average: 4, count: 1 },
      network: { average: null, count: 0 },
      organisation: { average: null, count: 0 },
      overall: { average: 5, count: 1 },
    }
    vi.spyOn(FeedbackRepository.prototype, 'findAll').mockResolvedValue([
      {
        id: 1,
        ip: '127.0.0.1',
        feedback: null,
        ratingFood: 4,
        ratingNetwork: null,
        ratingOrganisation: null,
        ratingOverall: 5,
        username: 'user1',
        userId: null,
        createdAt: new Date(),
        handledAt: null,
      },
    ])
    vi.spyOn(FeedbackRepository.prototype, 'summary').mockResolvedValue(summary)
    const app = await setupFastify()
    app.register(listFeedbackRoute, { prefix: '/list' })

    const response = await app.inject({ method: 'GET', url: '/list' })

    const payload = response.json<ListFeedbackPayloadSchema>()
    expect(payload.entries[0].feedback).toBeNull()
    expect(payload.entries[0].ratings).toEqual({
      food: 4,
      network: null,
      organisation: null,
      overall: 5,
    })
    expect(payload.summary).toEqual(summary)
  })
})
