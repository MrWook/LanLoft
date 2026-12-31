import { describe, expect, it, vi } from 'vitest'
import { type InjectOptions, type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import SeatingRepository from '../../../db/repository/Seating'
import SeatingError from '../../../services/seating/SeatingError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import assignSeatRoute from './assign.route'

const putOccupant = async (
  seatId: number | string,
  payload: InjectOptions['payload'],
) => {
  const app = await setupFastify()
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
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should seat the user', async () => {
    const assignMock = vi
      .spyOn(SeatingRepository.prototype, 'assignSeat')
      .mockResolvedValue()

    const response = await putOccupant(5, { userId: 3 })

    expect(response.statusCode).toBe(200)
    expect(assignMock).toHaveBeenCalledExactlyOnceWith(5, 3)
  })

  it('should clear the seat', async () => {
    const assignMock = vi
      .spyOn(SeatingRepository.prototype, 'assignSeat')
      .mockResolvedValue()

    const response = await putOccupant(5, { userId: null })

    expect(response.statusCode).toBe(200)
    expect(assignMock).toHaveBeenCalledExactlyOnceWith(5, null)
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
      expect(response.json().code).toBe(code)
    },
  )

  it('should refuse a seat id below 1', async () => {
    const assignMock = vi.spyOn(SeatingRepository.prototype, 'assignSeat')

    const response = await putOccupant(0, { userId: 3 })

    expect(response.statusCode).toBe(400)
    expect(assignMock).not.toHaveBeenCalled()
  })
})
