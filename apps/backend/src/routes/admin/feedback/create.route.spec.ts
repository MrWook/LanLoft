import { describe, expect, it, vi } from 'vitest'
import FeedbackRepository from '../../../db/repository/Feedback'
import UsersRepository from '../../../db/repository/Users'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import setupFastify from '../../../../tests/setup/setupFastify'
import createTestConfig from '../../../../tests/setup/createTestConfig'
import registerJwt from '../../../../tests/setup/registerJwt'
import registerRateLimit from '../../../../tests/setup/registerRateLimit'
import createFeedbackRoute from './create.route'
import type { ErrorBody } from '~/tests/utils/errorBody'
import type { CreateFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/createFeedback.schema'

const setupApp = async () => {
  const app = await setupFastify()
  await registerRateLimit(app)
  app.register(createFeedbackRoute, { prefix: '/create' })
  return app
}

const setupAppWithJwt = async () => {
  const app = await setupFastify()
  app.decorate('config', createTestConfig())
  await registerJwt(app)
  app.register(createFeedbackRoute, { prefix: '/create' })
  await app.ready()
  return app
}

const storedFeedback = {
  id: 1,
  ip: '127.0.0.1',
  feedback: 'Great!',
  ratingFood: null,
  ratingNetwork: null,
  ratingOrganisation: null,
  ratingOverall: null,
  username: 'user1',
  userId: null,
  createdAt: new Date('2024-01-01T00:00:00.000Z'),
  handledAt: null,
}

describe('POST /admin/feedback/create', () => {
  it('should create feedback successfully', async () => {
    const mockDate = new Date('2024-01-01T00:00:00.000Z')
    const mockFeedback = {
      id: 1,
      ip: '127.0.0.1',
      feedback: 'Great!',
      ratingFood: null,
      ratingNetwork: null,
      ratingOrganisation: null,
      ratingOverall: null,
      username: 'user1',
      userId: null,
      createdAt: mockDate,
      handledAt: null,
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
    const payload = response.json<CreateFeedbackPayloadSchema>()
    expect(payload.id).toBe(1)
    expect(payload.createdAt).toBe(mockDate.toISOString())
    expect(createMock).toHaveBeenCalled()
  })

  it('should store no sender for a guest', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue(storedFeedback)
    const app = await setupAppWithJwt()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { feedback: 'Great!', username: 'user1' },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'user1', userId: null }),
    )
  })

  it('should store the sender of a logged in attendee, whatever name they type', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue({ ...storedFeedback, userId: 5 })
    // The route reads the user again, so the session needs the stored user as well
    vi.spyOn(UsersRepository.prototype, 'findSession').mockResolvedValue({
      username: 'user1',
      status: UserStatus.ACTIVE,
      permissionGroupId: 2,
      isSuper: false,
      mustChangePassword: false,
      passwordChangedAt: null,
    })
    const app = await setupAppWithJwt()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { feedback: 'Great!', username: 'someone else' },
      cookies: {
        authorization: app.jwt.sign(
          {
            userId: 5,
            username: 'user1',
            permissionGroupId: 2,
            isSuper: false,
          },
          { expiresIn: '3d' },
        ),
      },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'someone else', userId: 5 }),
    )
  })

  it.each([
    ['an empty feedback', { feedback: '', username: '' }],
    ['a rating of 6', { ratings: { food: 6 }, username: '' }],
    ['a rating of 0', { ratings: { food: 0 }, username: '' }],
    ['a fractional rating', { ratings: { food: 3.5 }, username: '' }],
    ['only an unknown scale', { ratings: { music: 3 }, username: '' }],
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

  it('should store a feedback with only ratings', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue({
        ...storedFeedback,
        feedback: null,
        ratingFood: 5,
        ratingOverall: 3,
      })
    const app = await setupAppWithJwt()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { ratings: { food: 5, overall: 3 }, username: '' },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        feedback: null,
        ratingFood: 5,
        ratingNetwork: null,
        ratingOrganisation: null,
        ratingOverall: 3,
      }),
    )
    expect(response.json<CreateFeedbackPayloadSchema>().ratings).toEqual({
      food: 5,
      network: null,
      organisation: null,
      overall: 3,
    })
  })

  it('should store a text-only feedback', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue(storedFeedback)
    const app = await setupAppWithJwt()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload: { feedback: 'Great!', username: 'user1' },
    })

    expect(response.statusCode).toBe(200)
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ feedback: 'Great!', ratingFood: null }),
    )
  })

  it('should store a whitespace-only text next to a rating as no text', async () => {
    const createMock = vi
      .spyOn(FeedbackRepository.prototype, 'create')
      .mockResolvedValue(storedFeedback)
    const app = await setupAppWithJwt()

    await app.inject({
      method: 'POST',
      url: '/create',
      payload: { feedback: '   ', ratings: { food: 2 }, username: '' },
    })

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({ feedback: null, ratingFood: 2 }),
    )
  })

  it.each([
    ['neither text nor ratings', { username: '' }],
    ['empty ratings', { ratings: {}, username: '' }],
    ['whitespace without a rating', { feedback: '   ', username: '' }],
  ])('should refuse %s with feedbackEmpty', async (_, payload) => {
    const createMock = vi.spyOn(FeedbackRepository.prototype, 'create')
    const app = await setupApp()

    const response = await app.inject({
      method: 'POST',
      url: '/create',
      payload,
    })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe('feedbackEmpty')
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
    expect(refused.json<ErrorBody>().code).toBe('tooManyRequests')
    expect(createMock).toHaveBeenCalledTimes(30)
    expect((await send('10.0.0.2')).statusCode).toBe(200)
  })
})
