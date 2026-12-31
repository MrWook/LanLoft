import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import AnnouncementsRepository from '../../../db/repository/Announcements'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import endTakeoverRoute from './endTakeover.route'

const endTakeover = async (id: string) =>
  await injectAs(
    endTakeoverRoute,
    { method: 'POST', url: `/announcements/${id}/end-takeover` },
    undefined,
    '/announcements',
  )

describe('POST /admin/announcements/:id/end-takeover', () => {
  it('should need the create permission and publish the announcements topic', async () => {
    expect(await routeConfigsOf(endTakeoverRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'announcementsCreate',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

  it('sets takeoverUntil to now and publishes', async () => {
    const end = vi
      .spyOn(AnnouncementsRepository.prototype, 'endTakeover')
      .mockResolvedValue(true)

    const response = await endTakeover('5')

    expect(response.statusCode).toBe(200)
    expect(end).toHaveBeenCalledExactlyOnceWith(5, expect.any(Date))
  })

  it('answers 404 for an unknown announcement', async () => {
    vi.spyOn(
      AnnouncementsRepository.prototype,
      'endTakeover',
    ).mockResolvedValue(false)

    const response = await endTakeover('5')

    expect(response.statusCode).toBe(404)
  })
})
