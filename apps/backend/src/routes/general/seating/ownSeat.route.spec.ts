import { describe, expect, it, vi } from 'vitest'
import {
  type FastifyRequest,
  type InjectOptions,
  type RouteOptions,
} from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import SeatingError from '../../../services/seating/SeatingError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import ownSeatRoute from './ownSeat.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const ATTENDEE: NonNullable<FastifyRequest['user']> = {
  userId: 5,
  username: 'user1',
  permissionGroupId: 2,
  isSuper: false,
  exp: new Date(),
}

// The user stands in for the jwtVerify of the authentication hook, which sets request.user
const putOwnSeat = async (payload: InjectOptions['payload']) => {
  const app = await setupFastify()
  app.addHook('onRequest', async (request) => {
    request.user = ATTENDEE
  })
  app.register(ownSeatRoute, { prefix: '/seating' })
  return await app.inject({
    method: 'PUT',
    url: '/seating/own-seat',
    payload,
  })
}

describe('PUT /general/seating/own-seat', () => {
  // The permission check reads the name: the user group holds seatingCheckIn by seed, removing it switches self
  // check-in off
  it('should need the seatingCheckIn permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(ownSeatRoute, { prefix: '/seating' })

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'seatingCheckIn',
          isPermissionNeeded: true,
          liveUpdateTopics: [
            LiveUpdateTopic.SEATING,
            LiveUpdateTopic.ATTENDEES,
          ],
        },
      },
    ])
  })

  it('should seat the requesting user', async () => {
    const checkInMock = vi
      .spyOn(SeatingRepository.prototype, 'checkIn')
      .mockResolvedValue()

    const response = await putOwnSeat({ seatId: 5 })

    expect(response.statusCode).toBe(200)
    expect(checkInMock).toHaveBeenCalledExactlyOnceWith(ATTENDEE.userId, 5)
  })

  it('should let the requesting user leave', async () => {
    const checkInMock = vi
      .spyOn(SeatingRepository.prototype, 'checkIn')
      .mockResolvedValue()

    const response = await putOwnSeat({ seatId: null })

    expect(response.statusCode).toBe(200)
    expect(checkInMock).toHaveBeenCalledExactlyOnceWith(ATTENDEE.userId, null)
  })

  it.each([ErrorCodes.seatingSeatTaken, ErrorCodes.seatingSeatNotActive])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(SeatingRepository.prototype, 'checkIn').mockRejectedValue(
        new SeatingError(code),
      )

      const response = await putOwnSeat({ seatId: 5 })

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should refuse a body without a seat', async () => {
    const checkInMock = vi.spyOn(SeatingRepository.prototype, 'checkIn')

    const response = await putOwnSeat({})

    expect(response.statusCode).toBe(400)
    expect(checkInMock).not.toHaveBeenCalled()
  })
})
