import { describe, expect, it, vi } from 'vitest'
import FeedbackRepository from '../../../db/repository/Feedback'
import setupFastify from '../../../../tests/setup/setupFastify'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import createFeedbackRoute from './create.route'

const setupApp = async () => {
  const app = await setupFastify()
  await registerRateLimit(app)
  app.register(createFeedbackRoute, { prefix: '/create' })
  return app
}

const storedFeedback = {
  id: 1,
  ip: '127.0.0.1',
  feedback: 'Great!',
  username: 'user1',
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
}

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

  it.each([
    ['an empty feedback', { feedback: '', username: '' }],
    [
      'a feedback above its limit',
      { feedback: 'a'.repeat(5001), username: '' },
    ],
    [
      'a nickname longer than its column',
      { feedback: 'Great!', username: 'a'.repeat(192) },
    ],
  ])('should refuse %s', async (_, payload) => {
    const createMock = vi.spyOn(FeedbackRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(createMock).not.toHaveBeenCalled()
  })

  it('should refuse more than 30 feedbacks a minute from one IP', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue(storedFeedback)
    const app = await setupApp()
    const send = (remoteAddress: string) =>
      app.inject({
        method: 'POST',
        url: '/create',
        payload: { feedback: 'Great!', username: '' },
        remoteAddress,
      })
    for (let feedback = 0; feedback < 30; feedback += 1) {
      expect((await send('10.0.0.1')).statusCode).toBe(200)
    }

    const refused = await send('10.0.0.1')

    expect(refused.statusCode).toBe(429)
    expect(refused.json().code).toBe('tooManyRequests')
    expect(createMock).toHaveBeenCalledTimes(30)
    expect((await send('10.0.0.2')).statusCode).toBe(200)
  })
})
