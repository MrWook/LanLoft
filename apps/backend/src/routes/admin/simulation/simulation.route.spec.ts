import { afterEach, describe, expect, it, vi } from 'vitest'
import setupFastify from '../../../../tests/setup/setupFastify'
import type { SimulationStatus } from '../../../services/simulation/PartySimulation'
import statusRoute from './status.route'
import startRoute from './start.route'
import stopRoute from './stop.route'
import type { ErrorBody } from '~/tests/utils/errorBody'

const idle: SimulationStatus = {
  running: false,
  startedAt: null,
  counts: {},
  refused: 0,
  errors: 0,
}

const build = async (
  route: typeof statusRoute,
  simulation: {
    available: boolean
    start?: () => Promise<void>
    status?: SimulationStatus
  },
) => {
  const app = await setupFastify()
  const partySimulation = {
    isAvailable: vi.fn().mockResolvedValue(simulation.available),
    start: vi.fn(simulation.start ?? (() => Promise.resolve())),
    stop: vi.fn().mockResolvedValue(undefined),
    status: vi.fn().mockReturnValue(simulation.status ?? idle),
  }
  app.decorate('partySimulation', partySimulation as never)
  app.register(route, { prefix: '/simulation' })
  return { app, partySimulation }
}

describe('admin simulation routes', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('answers the status with available false while the setting is off', async () => {
    const { app } = await build(statusRoute, { available: false })

    const response = await app.inject({ method: 'GET', url: '/simulation/' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ available: false, ...idle })
  })

  it('answers the status with available true while the setting is on', async () => {
    const { app } = await build(statusRoute, { available: true })

    const response = await app.inject({ method: 'GET', url: '/simulation/' })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual({ available: true, ...idle })
  })

  it('refuses a start while the setting is off', async () => {
    const { app, partySimulation } = await build(startRoute, {
      available: false,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/simulation/start',
    })

    expect(response.statusCode).toBe(403)
    expect(response.json<ErrorBody>().code).toBe('simulationUnavailable')
    expect(partySimulation.start).not.toHaveBeenCalled()
  })

  it('refuses a start while it runs', async () => {
    const { app } = await build(startRoute, {
      available: true,
      start: async () => {
        throw app.customErrors.simulationRunning()
      },
    })

    const response = await app.inject({
      method: 'POST',
      url: '/simulation/start',
    })

    expect(response.statusCode).toBe(409)
    expect(response.json<ErrorBody>().code).toBe('simulationRunning')
  })

  it('starts and answers the status', async () => {
    const { app, partySimulation } = await build(startRoute, {
      available: true,
      status: { ...idle, running: true, startedAt: '2026-11-26T10:00:00.000Z' },
    })

    const response = await app.inject({
      method: 'POST',
      url: '/simulation/start',
    })

    expect(response.statusCode).toBe(200)
    expect(partySimulation.start).toHaveBeenCalledOnce()
    expect(response.json()).toMatchObject({ available: true, running: true })
  })

  // Switching the setting off during a start leaves the runner writing, so the stop must still go through.
  it('stops while the setting is off', async () => {
    const { app, partySimulation } = await build(stopRoute, {
      available: false,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/simulation/stop',
    })

    expect(response.statusCode).toBe(200)
    expect(partySimulation.stop).toHaveBeenCalledOnce()
    expect(response.json()).toMatchObject({ available: false, running: false })
  })

  it('stops and answers the status', async () => {
    const { app, partySimulation } = await build(stopRoute, {
      available: true,
    })

    const response = await app.inject({
      method: 'POST',
      url: '/simulation/stop',
    })

    expect(response.statusCode).toBe(200)
    expect(partySimulation.stop).toHaveBeenCalledOnce()
    expect(response.json()).toMatchObject({ running: false })
  })
})
