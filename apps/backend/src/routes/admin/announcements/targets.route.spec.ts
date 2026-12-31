import { describe, expect, it, vi } from 'vitest'
import ScheduledAnnouncementsRepository from '../../../db/repository/ScheduledAnnouncements'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import targetsRoute from './targets.route'

describe('GET /admin/announcements/targets', () => {
  it('should need the permission to create announcements', async () => {
    expect(await routeConfigsOf(targetsRoute)).toContainEqual({
      method: 'GET',
      config: { name: 'announcementsCreate', isPermissionNeeded: true },
    })
  })

  it('should list what an announcement can be aimed at', async () => {
    const options = {
      tournaments: [{ id: 1, name: 'CS2' }],
      permissionGroups: [{ id: 2, name: 'orga' }],
      seatingPlans: [{ id: 3, name: 'Hall' }],
      seatingTables: [{ id: 4, name: 'C1–C8' }],
      seatingAreas: [{ id: 5, name: 'Front' }],
      games: [{ id: 6, name: 'Quake' }],
    }
    vi.spyOn(
      ScheduledAnnouncementsRepository.prototype,
      'findTargetOptions',
    ).mockResolvedValue(options)

    const response = await injectAs(
      targetsRoute,
      { method: 'GET', url: '/announcements/targets' },
      undefined,
      '/announcements',
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(options)
  })
})
