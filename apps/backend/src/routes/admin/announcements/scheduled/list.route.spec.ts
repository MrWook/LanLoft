import { describe, expect, it, vi } from 'vitest'
import { AnnouncementTargetKind } from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import ScheduledAnnouncementsRepository from '../../../../db/repository/ScheduledAnnouncements'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import listScheduledRoute from './list.route'

describe('GET /admin/announcements/scheduled', () => {
  it('should need the permission to create announcements', async () => {
    expect(await routeConfigsOf(listScheduledRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'announcementsCreate', isPermissionNeeded: true },
    })
  })

  it('should list the pending announcements with their targets and return the repeat fields and the missed time', async () => {
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'findPending',
    ).mockResolvedValue([
      {
        id: 3,
        message: 'Finale um 20 Uhr',
        sendAt: new Date('2019-11-22T19:00:00.000Z'),
        takeoverSeconds: 120,
        repeatEveryHours: 6,
        repeatUntil: new Date('2019-11-24T12:00:00.000Z'),
        missedAt: new Date('2019-11-22T19:30:00.000Z'),
        createdBy: 'anna',
        isTargeted: true,
        targets: [
          { kind: AnnouncementTargetKind.TOURNAMENT, id: 2, name: 'CS2' },
        ],
      },
    ])

    const response = await injectAs(
      listScheduledRoute,
      { method: 'GET', url: '/scheduled' },
      undefined,
      '/scheduled',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual([
      {
        id: 3,
        message: 'Finale um 20 Uhr',
        sendAt: '2019-11-22T19:00:00.000Z',
        takeoverSeconds: 120,
        repeatEveryHours: 6,
        repeatUntil: '2019-11-24T12:00:00.000Z',
        missedAt: '2019-11-22T19:30:00.000Z',
        createdBy: 'anna',
        isTargeted: true,
        targets: [{ kind: 'tournament', id: 2, name: 'CS2' }],
      },
    ])
  })
})
