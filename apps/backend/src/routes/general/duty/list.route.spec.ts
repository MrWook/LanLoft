import { describe, expect, it, vi } from 'vitest'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { dutyShiftRow } from '../../../../tests/duty/fixtures'
import listDutyRoute from './list.route'
import type { ListDutyPayloadSchema } from '@repo/shared/src/api/general/duty/listDuty.schema'

describe('GET /general/duty', () => {
  it('should need the dutyList permission', async () => {
    const routes = await routeConfigsOf(listDutyRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'dutyList', isPermissionNeeded: true })
    }
  })

  it('should list the shifts with the nickname, else the username, and the note', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findAll').mockResolvedValue([
      dutyShiftRow(),
      dutyShiftRow({
        id: 4,
        userNickname: 'Nick',
        note: null,
        offeredAt: new Date('2026-11-20T10:00:00.000Z'),
        seriesId: 7,
      }),
    ])

    const response = await injectAs(listDutyRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      shifts: [
        {
          id: 3,
          title: 'Entrance desk',
          user: { id: 5, displayName: 'user1' },
          start: '2026-11-21T10:00:00.000Z',
          end: '2026-11-21T12:00:00.000Z',
          note: 'Bring the cash box',
          offered: false,
          seriesId: null,
        },
        {
          id: 4,
          title: 'Entrance desk',
          user: { id: 5, displayName: 'Nick' },
          start: '2026-11-21T10:00:00.000Z',
          end: '2026-11-21T12:00:00.000Z',
          note: null,
          offered: true,
          seriesId: 7,
        },
      ],
    })
  })

  it('should show the shift of a deleted user as unassigned', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findAll').mockResolvedValue([
      dutyShiftRow({ userId: null, userUsername: null }),
    ])

    const response = await injectAs(listDutyRoute, {
      method: 'GET',
      url: '/tournaments',
    })

    expect(response.json<ListDutyPayloadSchema>().shifts[0].user).toBeNull()
  })
})
