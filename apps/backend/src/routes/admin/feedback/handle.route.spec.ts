import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import FeedbackRepository from '../../../db/repository/Feedback'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import handleFeedbackRoute from './handle.route'

const entry = {
  id: 4,
  ip: '10.0.0.5',
  username: 'Gordon',
  userId: null,
  feedback: 'More pizza please',
  ratingFood: null,
  ratingNetwork: null,
  ratingOrganisation: null,
  ratingOverall: null,
  createdAt: new Date('2026-10-14T18:00:00.000Z'),
  handledAt: null,
}

const put = async (id: string, payload: object) =>
  await injectAs(
    handleFeedbackRoute,
    { method: 'PUT', url: `/feedback/${id}/handled`, payload },
    undefined,
    '/feedback',
  )

describe('PUT /admin/feedback/:id/handled', () => {
  it('should need its own permission and publish the feedback topic', async () => {
    expect(await routeConfigsOf(handleFeedbackRoute)).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'feedbackHandle',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.FEEDBACK],
        },
      },
    ])
  })

  it('should mark the feedback as handled now', async () => {
    // only the clock, as faked timers would stall the app's setup
    vi.useFakeTimers({
      now: new Date('2026-10-14T20:00:00.000Z'),
      toFake: ['Date'],
    })
    const updateMock = vi
      .spyOn(FeedbackRepository.prototype, 'update')
      .mockImplementation(async (_id, data) => ({ ...entry, ...data }))

    const response = await put('4', { isHandled: true })
    vi.useRealTimers()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      id: 4,
      handledAt: '2026-10-14T20:00:00.000Z',
    })
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(4, {
      handledAt: new Date('2026-10-14T20:00:00.000Z'),
    })
  })

  it('should open a handled feedback again', async () => {
    const updateMock = vi
      .spyOn(FeedbackRepository.prototype, 'update')
      .mockResolvedValue(entry)

    const response = await put('4', { isHandled: false })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ id: 4, handledAt: null })
    expect(updateMock).toHaveBeenCalledExactlyOnceWith(4, { handledAt: null })
  })

  it('should answer 404 for a feedback that is gone', async () => {
    vi.spyOn(FeedbackRepository.prototype, 'update').mockResolvedValue(null)

    const response = await put('4', { isHandled: true })

    expect(response.statusCode).toBe(404)
  })

  it('should reject a body without the flag', async () => {
    const updateMock = vi.spyOn(FeedbackRepository.prototype, 'update')

    const response = await put('4', {})

    expect(response.statusCode).toBe(400)
    expect(updateMock).not.toHaveBeenCalled()
  })
})
