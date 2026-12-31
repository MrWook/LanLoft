import { describe, expect, it, vi } from 'vitest'
import { type InjectOptions, type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import Notifier from '../../../services/notifications/Notifier'
import { NotificationKey } from '../../../services/notifications/messages'
import SeatingError from '../../../services/seating/SeatingError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import { ATTENDEE } from '../../../../tests/tournament/routeHarness'
import setupFastify from '../../../../tests/setup/setupFastify'
import assignSeatRoute from './assign.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const putOccupant = async (
  seatId: number | string,
  payload: InjectOptions['payload'],
) => {
  const app = await setupFastify()
  // stands in for the jwtVerify of the authentication hook: the desk's user
  app.addHook('onRequest', async (request) => {
    request.user = ATTENDEE
  })
  app.register(assignSeatRoute, { prefix: '/seating' })
  return await app.inject({
    method: 'PUT',
    url: `/seating/seats/${seatId}/occupant`,
    payload,
  })
}

describe('PUT /general/seating/seats/:seatId/occupant', () => {
  it('should need the seatingAssign permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(assignSeatRoute, { prefix: '/seating' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'seatingAssign',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.SEATING,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should seat the user', async () => {
    const assignMock = vi
      .spyOn(SeatingRepository.prototype, 'assignSeat')
      .mockResolvedValue('7')

    const response = await putOccupant(5, { userId: 3 })

    expect(response.statusCode).toBe(200)
    expect(assignMock).toHaveBeenCalledExactlyOnceWith(5, 3)
  })

  it('should clear the seat of the occupant the desk saw', async () => {
    const unseatMock = vi
      .spyOn(SeatingRepository.prototype, 'unseat')
      .mockResolvedValue()
    const assignMock = vi.spyOn(SeatingRepository.prototype, 'assignSeat')

    const response = await putOccupant(5, { userId: null, occupantUserId: 3 })

    expect(response.statusCode).toBe(200)
    expect(unseatMock).toHaveBeenCalledExactlyOnceWith(5, 3)
    expect(assignMock).not.toHaveBeenCalled()
  })

  it('should refuse a clear that names no occupant', async () => {
    const unseatMock = vi.spyOn(SeatingRepository.prototype, 'unseat')

    const response = await putOccupant(5, { userId: null })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.paramsInvalid)
    expect(unseatMock).not.toHaveBeenCalled()
  })

  it('should answer 409 when someone else sits on the seat by now', async () => {
    vi.spyOn(SeatingRepository.prototype, 'unseat').mockRejectedValue(
      new SeatingError(ErrorCodes.seatingOccupantChanged),
    )

    const response = await putOccupant(5, { userId: null, occupantUserId: 3 })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(
      ErrorCodes.seatingOccupantChanged,
    )
  })

  it.each([
    ErrorCodes.userNotFound,
    ErrorCodes.seatingSeatNotActive,
    ErrorCodes.seatingSeatTaken,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(SeatingRepository.prototype, 'assignSeat').mockRejectedValue(
        new SeatingError(code),
      )

      const response = await putOccupant(5, { userId: 3 })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should refuse a seat id below 1', async () => {
    const assignMock = vi.spyOn(SeatingRepository.prototype, 'assignSeat')

    const response = await putOccupant(0, { userId: 3 })

    expect(response.statusCode).toBe(400)
    expect(assignMock).not.toHaveBeenCalled()
  })
  describe('notifications', () => {
    it('should tell the user which seat they got, except the admin who placed them', async () => {
      vi.spyOn(SeatingRepository.prototype, 'assignSeat').mockResolvedValue('7')
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)

      const response = await putOccupant(5, { userId: 3 })

      expect(response.statusCode).toBe(200)
      expect(notifyMock).toHaveBeenCalledExactlyOnceWith(
        [3],
        NotificationKey.SEAT_ASSIGNED,
        { seat: '7' },
        ATTENDEE.userId,
      )
    })

    it('should tell nobody when the seat is cleared', async () => {
      vi.spyOn(SeatingRepository.prototype, 'unseat').mockResolvedValue()
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)

      await putOccupant(5, { userId: null, occupantUserId: 3 })

      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should tell nobody when the user already sat there', async () => {
      // The repository resolves null when the seat already held that user
      vi.spyOn(SeatingRepository.prototype, 'assignSeat').mockResolvedValue(
        null,
      )
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)

      const response = await putOccupant(5, { userId: 3 })

      expect(response.statusCode).toBe(200)
      expect(notifyMock).not.toHaveBeenCalled()
    })

    it('should tell nobody when the seat is refused', async () => {
      vi.spyOn(SeatingRepository.prototype, 'assignSeat').mockRejectedValue(
        new SeatingError(ErrorCodes.seatingSeatTaken),
      )
      const notifyMock = vi
        .spyOn(Notifier.prototype, 'notify')
        .mockResolvedValue(true)

      await putOccupant(5, { userId: 3 })

      expect(notifyMock).not.toHaveBeenCalled()
    })
  })
})
