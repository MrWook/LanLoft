import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import HelpDeskTicketsRepository from '../../../db/repository/HelpDeskTickets'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import { dutyShiftRow } from '../../../../tests/duty/fixtures'
import nowDutyRoute from './now.route'
import type { NowDutyPayloadSchema } from '@repo/shared/src/api/general/duty/nowDuty.schema'

describe('GET /general/duty/now', () => {
  beforeEach(() => {
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countOpen',
    ).mockResolvedValue(0)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should be public', async () => {
    const routes = await routeConfigsOf(nowDutyRoute)

    expect(routes.map(({ method }) => method)).toContain('GET')
    for (const { config } of routes) {
      expect(config).toEqual({ name: 'dutyNow', isPermissionNeeded: false })
    }
  })

  it('dutyNow works without login and has no note', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-21T11:00:00.000Z'))
    const findMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'findRunningAndNext')
      .mockResolvedValue({
        running: [dutyShiftRow()],
        next: dutyShiftRow({
          id: 4,
          title: 'Bar',
          userNickname: 'Nick',
          start: new Date('2026-11-21T12:00:00.000Z'),
          end: new Date('2026-11-21T14:00:00.000Z'),
        }),
      })

    const response = await injectAs(
      nowDutyRoute,
      { method: 'GET', url: '/tournaments/now' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(findMock).toHaveBeenCalledWith(new Date('2026-11-21T11:00:00.000Z'))
    expect(response.json()).toEqual({
      running: [
        {
          title: 'Entrance desk',
          displayName: 'user1',
          start: '2026-11-21T10:00:00.000Z',
          end: '2026-11-21T12:00:00.000Z',
        },
      ],
      next: {
        title: 'Bar',
        displayName: 'Nick',
        start: '2026-11-21T12:00:00.000Z',
        end: '2026-11-21T14:00:00.000Z',
      },
      openTickets: 0,
    })
  })

  it('should answer an empty rota with nothing running and no next shift', async () => {
    vi.spyOn(
      DutyShiftsRepository.prototype,
      'findRunningAndNext',
    ).mockResolvedValue({ running: [], next: null })

    const response = await injectAs(
      nowDutyRoute,
      { method: 'GET', url: '/tournaments/now' },
      null,
    )

    expect(response.json()).toEqual({ running: [], next: null, openTickets: 0 })
  })

  it('should leave the name of an unassigned shift null', async () => {
    vi.spyOn(
      DutyShiftsRepository.prototype,
      'findRunningAndNext',
    ).mockResolvedValue({
      running: [dutyShiftRow({ userId: null, userUsername: null })],
      next: null,
    })

    const response = await injectAs(
      nowDutyRoute,
      { method: 'GET', url: '/tournaments/now' },
      null,
    )

    expect(
      response.json<NowDutyPayloadSchema>().running[0].displayName,
    ).toBeNull()
  })

  it('adds the count of open tickets and nothing else about them', async () => {
    vi.spyOn(
      DutyShiftsRepository.prototype,
      'findRunningAndNext',
    ).mockResolvedValue({ running: [], next: null })
    vi.spyOn(
      HelpDeskTicketsRepository.prototype,
      'countOpen',
    ).mockResolvedValue(2)

    const response = await injectAs(
      nowDutyRoute,
      { method: 'GET', url: '/tournaments/now' },
      null,
    )

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      running: [],
      next: null,
      openTickets: 2,
    })
  })
})
