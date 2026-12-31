import { describe, expect, it, vi } from 'vitest'
import { type InjectOptions, type RouteOptions } from 'fastify'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  SeatingElementKind,
  SeatingSide,
} from '@repo/shared/src/api/general/seating/seatingTypes'
import type { EditSeatingPlanBodySchema } from '@repo/shared/src/api/admin/seating/editSeatingPlan.schema'
import SeatingRepository from '../../../db/repository/Seating'
import SeatingError from '../../../services/seating/SeatingError'
import { ErrorCodes } from '../../../fastify/errors/customErrors'
import setupFastify from '../../../../tests/setup/setupFastify'
import editSeatingPlanRoute from './edit.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const body: EditSeatingPlanBodySchema = {
  version: 2,
  name: 'Halle',
  widthCm: 1200,
  depthCm: 1960,
  elements: [
    {
      id: 2,
      kind: SeatingElementKind.TABLE,
      label: '',
      x: 130,
      y: 160,
      widthCm: 80,
      depthCm: 180,
      seats: [
        { id: 3, side: SeatingSide.LEFT, position: 0, label: '1' },
        { side: SeatingSide.LEFT, position: 1, label: '2' },
      ],
    },
  ],
  confirmedRemovals: [{ seatId: 9, userId: 4 }],
}

const inject = async (payload: InjectOptions['payload']) => {
  const app = await setupFastify()
  app.register(editSeatingPlanRoute, { prefix: '/seating' })
  return await app.inject({ method: 'PUT', url: '/seating/1', payload })
}

describe('PUT /admin/seating/:id', () => {
  it('should need a permission and publish the seating topic', async () => {
    const app = await setupFastify()
    const routes: Pick<RouteOptions, 'method' | 'config'>[] = []
    app.addHook('onRoute', ({ method, config }) => {
      routes.push({ method, config })
    })
    await app.register(editSeatingPlanRoute)

    expect(routes).toEqual([
      {
        method: 'PUT',
        config: {
          name: 'seatingPlanEdit',
          isPermissionNeeded: true,
          liveUpdateTopics: [LiveUpdateTopic.SEATING],
        },
      },
    ])
  })

  it('should save the layout as sent', async () => {
    const saveMock = vi
      .spyOn(SeatingRepository.prototype, 'saveLayout')
      .mockResolvedValue(true)

    const response = await inject(body)

    expect(response.statusCode).toBe(200)
    expect(saveMock).toHaveBeenCalledExactlyOnceWith(1, body)
  })

  it('should fail for an unknown plan', async () => {
    vi.spyOn(SeatingRepository.prototype, 'saveLayout').mockResolvedValue(false)

    const response = await inject(body)

    expect(response.statusCode).toBe(404)
    expect(response.json<ErrorBody>().code).toBe('notFound')
  })

  it.each([
    ErrorCodes.seatingOccupiedSeatRemoved,
    ErrorCodes.seatingLayoutInvalid,
  ])(
    'should answer with the code %s the repository refuses with',
    async (code) => {
      vi.spyOn(SeatingRepository.prototype, 'saveLayout').mockRejectedValue(
        new SeatingError(code),
      )

      const response = await inject(body)

      expect(response.statusCode).toBe(400)
      expect(response.json<ErrorBody>().code).toBe(code)
    },
  )

  it('should answer with 409 when the plan changed since it was loaded', async () => {
    vi.spyOn(SeatingRepository.prototype, 'saveLayout').mockRejectedValue(
      new SeatingError(ErrorCodes.seatingPlanChanged),
    )

    const response = await inject(body)

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.seatingPlanChanged)
  })

  it('should refuse a seat label of blanks', async () => {
    const saveMock = vi.spyOn(SeatingRepository.prototype, 'saveLayout')

    const response = await inject({
      ...body,
      elements: [
        {
          ...body.elements[0],
          seats: [{ side: SeatingSide.LEFT, position: 0, label: '  ' }],
        },
      ],
    })

    expect(response.statusCode).toBe(400)
    expect(saveMock).not.toHaveBeenCalled()
  })
})
