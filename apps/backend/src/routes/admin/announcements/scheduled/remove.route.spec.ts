import { describe, expect, it, vi } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import removeScheduledRoute from './remove.route'

const remove = async (id: string) =>
  await injectAs(
    removeScheduledRoute,
    { method: 'DELETE', url: `/scheduled/${id}` },
    undefined,
    '/scheduled',
  )

describe('DELETE /admin/announcements/scheduled/:id', () => {
  it('should need its own permission and publish the announcements topic', async () => {
    expect(await routeConfigsOf(removeScheduledRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'announcementsScheduledDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.ANNOUNCEMENTS],
        },
      },
    ])
  })

  it('should remove the pending announcement', async () => {
    const removeMock = vi
      .spyOn(ScheduledAnnouncementsRepository.prototype, 'remove')
      .mockResolvedValue(true)

    const response = await remove('4')

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledExactlyOnceWith(4)
  })

  it('should answer 404 for one that is gone', async () => {
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'remove',
    ).mockResolvedValue(false)

    const response = await remove('4')

    expect(response.statusCode).toBe(404)
  })

  it('should reject a non-numeric id', async () => {
    const removeMock = vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'remove',
    )

    const response = await remove('abc')

    expect(response.statusCode).toBe(400)
    expect(removeMock).not.toHaveBeenCalled()
  })
})
