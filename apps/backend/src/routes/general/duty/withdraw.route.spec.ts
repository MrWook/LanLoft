import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import Notifier from '../../../services/notifications/Notifier'
import {
  injectAs,
  routeConfigsOf,
} from '../../../../tests/tournament/routeHarness'
import withdrawDutyRoute from './withdraw.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const send = (url = '/general/duty/3/offer') =>
  injectAs(
    withdrawDutyRoute,
    { method: 'DELETE', url },
    undefined,
    '/general/duty',
  )

describe('DELETE /general/duty/:id/offer', () => {
  let withdrawMock: MockInstance<DutyShiftsRepository['withdraw']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue({
      id: 3,
      title: 'Entrance desk',
      userId: 5,
      start: new Date('2026-11-21T20:00:00.000Z'),
      end: new Date('2026-11-21T22:00:00.000Z'),
      note: null,
      offeredAt: new Date('2026-11-20T10:00:00.000Z'),
      remindedUserId: null,
      unheldNotifiedAt: null,
      seriesId: null,
    })
    withdrawMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'withdraw')
      .mockResolvedValue(true)
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need the dutyWithdraw permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(withdrawDutyRoute)).toEqual([
      {
        method: 'DELETE',
        config: {
          name: 'dutyWithdraw',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should withdraw the offer without a notification', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(withdrawMock).toHaveBeenCalledExactlyOnceWith(3, 5, expect.any(Date))
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer 409 when the user does not hold the shift', async () => {
    withdrawMock.mockResolvedValue(false)

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutyShiftNotHeld)
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await send('/general/duty/99/offer')

    expect(response.statusCode).toBe(404)
    expect(withdrawMock).not.toHaveBeenCalled()
  })
})
