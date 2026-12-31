import { describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import { FoodRunStatus } from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type SimulationClient from '../SimulationClient'
import type { SimulationRequest, SimulationResponse } from '../SimulationClient'
import type { LiveUser } from './helpers'
import { joinRun } from './foodRun'
import type { ActionContext } from './types'

const joiner: LiveUser = {
  id: 7,
  username: 'sim-07',
  permissionGroupId: 2,
  role: 'attendee',
  nickname: null,
  checkedInAt: new Date(),
}

const emptyRun: GetFoodRunResponse = {
  id: 5,
  title: 'Pizza Bella',
  description: '',
  deadline: '2099-11-24T19:00:00.000Z',
  status: FoodRunStatus.OPEN,
  host: { id: 1, displayName: 'Gordon' },
  restaurant: null,
  orderedAt: null,
  deliveredAt: null,
  canManage: false,
  menu: [],
  people: [],
  itemTotals: [],
  total: 0,
}

// The client answers the dish with the given response and every other request with 200
const contextAnswering = (dish: SimulationResponse) => {
  const request = vi.fn((_user: LiveUser, sent: SimulationRequest) =>
    Promise.resolve(
      sent.url.endsWith('/menu') ? dish : { statusCode: 200, json: null },
    ),
  )
  const context: ActionContext = {
    // A join reads nothing from the database, it only sends requests
    fastify: {} as FastifyInstance,
    client: { request } as unknown as SimulationClient,
    users: [joiner],
    // A draw above the chance of an extra dish, so only the empty menu makes the joiner add one
    random: () => 0.99,
  }
  return { context, request }
}

describe('joinRun', () => {
  it('adds a dish to an empty menu and orders it', async () => {
    const { context, request } = contextAnswering({
      statusCode: 200,
      json: { id: 31 },
    })

    const result = await joinRun(context, emptyRun, joiner)

    expect(result).toBe('done')
    expect(request).toHaveBeenCalledTimes(2)
    expect(request.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      url: '/api/general/food-runs/5/menu',
    })
    expect(request.mock.calls[1][1]).toMatchObject({
      method: 'PUT',
      url: '/api/general/food-runs/5/lines',
      body: { lines: [expect.objectContaining({ menuItemId: 31 })] },
    })
  })

  it('skips without sending lines when the dish for an empty menu was refused', async () => {
    const { context, request } = contextAnswering({
      statusCode: 409,
      json: { code: 'foodRunNotOpen' },
    })

    const result = await joinRun(context, emptyRun, joiner)

    expect(result).toBe('skipped')
    expect(request).toHaveBeenCalledOnce()
  })
})
