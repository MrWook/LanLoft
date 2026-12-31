import { describe, expect, it, vi } from 'vitest'
import FeedbackRepository from '../../../db/repository/Feedback'
import setupFastify from '../../../../tests/setup/setupFastify'
import createFeedbackRoute from './create.route'

describe('POST /admin/feedback/create', () => {
  it('should create feedback successfully', async () => {
    const mockDate = new Date('2024-01-01T00:00:00.000Z')
    const mockFeedback = {
      id: 1,
      ip: '127.0.0.1',
      feedback: 'Great!',
      username: 'user1',
      createdAt: mockDate,
    }

    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue(mockFeedback)

    const app = await setupFastify()
    app.register(createFeedbackRoute, { prefix: '/create' })
    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: {
        feedback: 'Great!',
        username: 'user1',
      },
    })

    expect(response.statusCode).toBe(200)
    const payload = response.json()
    expect(payload.id).toBe(1)
    expect(payload.createdAt).toBe(mockDate.toISOString())
    expect(createMock).toHaveBeenCalled()
  })
})
