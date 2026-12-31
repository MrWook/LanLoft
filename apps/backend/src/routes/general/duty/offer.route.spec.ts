import { beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import DutyShiftsRepository from '../../../db/repository/DutyShifts'
import SettingsRepository from '../../../db/repository/Settings'
import UsersRepository from '../../../db/repository/Users'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import {
  injectAs,
  routeConfigsOf,
  storedUser,
} from '../../../../tests/tournament/routeHarness'
import offerDutyRoute from './offer.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const offeredShift = (offeredAt: Date | null = null) => ({
  id: 3,
  title: 'Entrance desk',
  userId: 5,
  start: new Date('2026-11-21T20:00:00.000Z'),
  end: new Date('2026-11-21T22:00:00.000Z'),
  note: null,
  offeredAt,
  remindedUserId: null,
  unheldNotifiedAt: null,
  seriesId: null,
})

const send = (url = '/general/duty/3/offer') =>
  injectAs(offerDutyRoute, { method: 'POST', url }, undefined, '/general/duty')

describe('POST /general/duty/:id/offer', () => {
  let offerMock: MockInstance<DutyShiftsRepository['offer']>
  let notifyMock: MockInstance<Notifier['notify']>

  beforeEach(() => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(
      offeredShift(),
    )
    offerMock = vi
      .spyOn(DutyShiftsRepository.prototype, 'offer')
      .mockResolvedValue('offered')
    vi.spyOn(SettingsRepository.prototype, 'findValue').mockResolvedValue('UTC')
    vi.spyOn(UsersRepository.prototype, 'findByStatus').mockResolvedValue([
      storedUser({ id: 5 }),
      storedUser({ id: 6 }),
      storedUser({ id: 7 }),
    ])
    notifyMock = vi.spyOn(Notifier.prototype, 'notify').mockResolvedValue(true)
  })

  it('should need the dutyOffer permission and publish the duty topic', async () => {
    expect(await routeConfigsOf(offerDutyRoute)).toEqual([
      {
        method: 'POST',
        config: {
          name: 'dutyOffer',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.DUTY],
        },
      },
    ])
  })

  it('should offer the shift and tell every active user but the holder', async () => {
    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(offerMock).toHaveBeenCalledExactlyOnceWith(3, 5, expect.any(Date))
    expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
      [5, 6, 7],
      NotificationKey.DUTY_SHIFT_OFFERED,
      { title: 'Entrance desk', start: '20:00', end: '22:00' },
      5,
    )
  })

  it('should answer 409 and stay quiet when the user does not hold the shift', async () => {
    offerMock.mockResolvedValue('notHeld')

    const response = await send()

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.dutyShiftNotHeld)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should not tell anybody again about a shift that was offered already', async () => {
    offerMock.mockResolvedValue('alreadyOffered')

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).not.toHaveBeenCalled()
  })

  it('should answer 404 for an unknown shift', async () => {
    vi.spyOn(DutyShiftsRepository.prototype, 'findById').mockResolvedValue(null)

    const response = await send('/general/duty/99/offer')

    expect(response.statusCode).toBe(404)
    expect(offerMock).not.toHaveBeenCalled()
  })

  it('should answer 200 when looking up the recipients fails after the write', async () => {
    vi.spyOn(UsersRepository.prototype, 'findByStatus').mockRejectedValue(
      new Error('down'),
    )

    const response = await send()

    expect(response.statusCode).toBe(200)
    expect(notifyMock).not.toHaveBeenCalled()
  })
})
