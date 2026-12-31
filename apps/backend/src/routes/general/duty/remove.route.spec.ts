import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { NotificationKey } from '@repo/shared/src/api/notificationPaths'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import SettingsRepository from '../../../db/repository/Settings'
import Notifier from '../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import removeDutyRoute from './remove.route'

const removedShift = (userId: number | null) => ({
  title: 'Entrance desk',
  userId,
  start: new Date('2026-11-21T08:00:00.000Z'),
})

describe('DELETE /general/duty/:id', () => {
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('UTC')
  })

  it('should need the dutyDelete permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(removeDutyRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'dutyDelete',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should remove the shift', async () => {
    const removeMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'remove')
      .mockResolvedValue(removedShift(null))

    const response = await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
    expect(removeMock).toHaveBeenCalledWith(3)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should notify the holder the delete took the shift from', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'remove').mockResolvedValue(
      removedShift(8),
    )

    await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/3',
    })

    // the remover (user 5) is passed so the notifier leaves them out
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [8],
      NotificationKey.DUTY_SHIFT_REMOVED,
      { title: 'Entrance desk', time: '08:00' },
      5,
    )
  })

  it('should still answer 200 when the notification fails', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'remove').mockResolvedValue(
      removedShift(8),
    )
    notifyMock.mockRejectedValue(new Error('push down'))

    const response = await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/3',
    })

    expect(response.statusCode).toBe(200)
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'remove').mockResolvedValue(null)

    const response = await injectAs(removeDutyRoute, {
      method: 'DELETE',
      url: '/tournaments/99',
    })

    expect(response.statusCode).toBe(404)
    expect(notifyMock).not.toHaveBeenCalled()
  })
})
