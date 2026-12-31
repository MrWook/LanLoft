import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { NotificationKey } from '@repo/shared/src/api/notificationPaths'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import SettingsRepository from '../../../../db/repository/Settings'
import Notifier from '../../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../../tests/tournament/routeHarness'
import removeSeriesRoute from './remove.route'

const del = (query = '') =>
  injectAs(
    removeSeriesRoute,
    { method: 'DELETE', url: `/general/duty/series/4${query}` },
    undefined,
    '/general/duty/series',
  )

describe('DELETE /general/duty/series/:id', () => {
  let removeMock: MockInstance<DutyShiftsRepository['removeSeries']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    removeMock = vi.spyOn(DutyShiftsRepository.prototype, 'removeSeries')
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('UTC')
  })

  it('should need the dutySeriesRemove permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(removeSeriesRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'dutySeriesRemove',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should answer the held shifts and delete nothing without confirmHeld', async () => {
    removeMock.mockResolvedValue({
      status: 'confirmNeeded',
      held: [
        {
          id: 9,
          title: 'Desk',
          start: new Date('2026-11-21T08:00:00.000Z'),
          holderName: 'Nick',
        },
      ],
    })

    const response = await del()

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({
      status: 'confirmNeeded',
      held: [
        {
          id: 9,
          title: 'Desk',
          start: '2026-11-21T08:00:00.000Z',
          holderName: 'Nick',
        },
      ],
    })
    expect(removeMock).toHaveBeenCalledWith(4, expect.any(Date), false)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should pass confirmHeld on and notify the holders of deleted shifts', async () => {
    removeMock.mockResolvedValue({
      status: 'deleted',
      kept: 1,
      removed: [
        {
          title: 'Desk',
          start: new Date('2026-11-21T08:00:00.000Z'),
          userId: 8,
        },
        {
          title: 'Desk',
          start: new Date('2026-11-21T12:00:00.000Z'),
          userId: null,
        },
      ],
    })

    const response = await del('?confirmHeld=true')

    expect(response.json()).toEqual({ status: 'deleted', deleted: 2, kept: 1 })
    expect(removeMock).toHaveBeenCalledWith(4, expect.any(Date), true)
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [8],
      NotificationKey.DUTY_SHIFT_REMOVED,
      { title: 'Desk', time: '08:00' },
      5,
    )
  })

  it('should answer 200 even when the notification fails', async () => {
    removeMock.mockResolvedValue({
      status: 'deleted',
      kept: 0,
      removed: [
        {
          title: 'Desk',
          start: new Date('2026-11-21T08:00:00.000Z'),
          userId: 8,
        },
      ],
    })
    notifyMock.mockRejectedValue(new Error('push down'))

    const response = await del('?confirmHeld=true')

    expect(response.statusCode).toBe(200)
  })

  it('should answer deleted 0 when every shift has started', async () => {
    removeMock.mockResolvedValue({ status: 'deleted', kept: 3, removed: [] })

    const response = await del('')

    expect(response.json()).toEqual({ status: 'deleted', deleted: 0, kept: 3 })
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should notify the other holders when one notification fails', async () => {
    removeMock.mockResolvedValue({
      status: 'deleted',
      kept: 0,
      removed: [
        {
          title: 'Desk',
          start: new Date('2026-11-21T08:00:00.000Z'),
          userId: 8,
        },
        {
          title: 'Desk',
          start: new Date('2026-11-21T10:00:00.000Z'),
          userId: 9,
        },
      ],
    })
    notifyMock.mockRejectedValueOnce(new Error('push down'))

    const response = await del('?confirmHeld=true')

    expect(response.statusCode).toBe(200)
    expect(notifyMock).toHaveBeenCalledTimes(2)
  })

  it('should answer 404 for an unknown series', async () => {
    removeMock.mockResolvedValue({ status: 'notFound' })

    const response = await del()

    expect(response.statusCode).toBe(404)
  })
})
