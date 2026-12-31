import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { FastifyInstance } from 'fastify'
import PartySimulation from './PartySimulation'
import type { SimulationAction } from './actions/types'
import buildBaseSet from './buildBaseSet'

const { findValue } = vi.hoisted(() => ({ findValue: vi.fn() }))

vi.mock('./buildBaseSet', () => ({ default: vi.fn() }))
vi.mock('../../db/repository/Settings', () => ({
  default: class {
    findValue = findValue
  },
}))

const log = { debug: vi.fn(), info: vi.fn(), warn: vi.fn() }
const fastify = {
  db: {},
  log,
  customErrors: {
    simulationRunning: () => new Error('simulationRunning'),
    simulationSuspended: () => new Error('simulationSuspended'),
  },
} as unknown as FastifyInstance

const createAction = (
  run: SimulationAction['run'],
  // The name is one of the real actions, since the type lists them.
  name: SimulationAction['name'] = 'poll',
): SimulationAction => ({ name, weight: 1, run })

const create = (actions: SimulationAction[]) =>
  new PartySimulation(fastify, { actions, random: () => 0 })

describe('PartySimulation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(buildBaseSet).mockResolvedValue([])
    findValue.mockResolvedValue('true')
    log.debug.mockClear()
    log.warn.mockClear()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('start builds the base set and runs an action every 3000 ms', async () => {
    const run = vi.fn().mockResolvedValue('done')
    const simulation = create([createAction(run)])

    const startedAt = new Date().toISOString()
    await simulation.start()
    expect(buildBaseSet).toHaveBeenCalledTimes(1)
    expect(run).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(2)

    const status = simulation.status()
    expect(status.running).toBe(true)
    expect(status.counts).toEqual({ poll: 2 })
    expect(status.startedAt).toBe(startedAt)
    await simulation.stop()
  })

  it('does not count a skipped action', async () => {
    const simulation = create([createAction(async () => 'skipped')])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(simulation.status().counts).toEqual({})
    await simulation.stop()
  })

  it('a 4xx result counts as refused and the loop goes on', async () => {
    const run = vi.fn().mockResolvedValue({ statusCode: 403 })
    const simulation = create([createAction(run)])
    await simulation.start()

    await vi.advanceTimersByTimeAsync(6000)

    expect(run).toHaveBeenCalledTimes(2)
    expect(simulation.status().refused).toBe(2)
    expect(simulation.status().errors).toBe(0)
    expect(log.debug).toHaveBeenCalled()
    await simulation.stop()
  })

  it('a 5xx result and a thrown error count as errors and the loop goes on', async () => {
    const run = vi
      .fn()
      .mockResolvedValueOnce({ statusCode: 500 })
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValue('done')
    const simulation = create([createAction(run)])
    await simulation.start()

    await vi.advanceTimersByTimeAsync(9000)

    expect(simulation.status().errors).toBe(2)
    expect(simulation.status().counts).toEqual({ poll: 1 })
    expect(log.warn).toHaveBeenCalledTimes(2)
    expect(simulation.status().running).toBe(true)
    await simulation.stop()
  })

  it('the loop stops when simulationAvailable is no longer true', async () => {
    const run = vi.fn().mockResolvedValue('done')
    const simulation = create([createAction(run)])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)

    findValue.mockResolvedValue('false')
    await vi.advanceTimersByTimeAsync(3000)

    expect(run).toHaveBeenCalledTimes(1)
    expect(simulation.status().running).toBe(false)
    expect(simulation.status().startedAt).toBeNull()
    await vi.advanceTimersByTimeAsync(9000)
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('isAvailable reads the setting every time', async () => {
    const simulation = create([])
    expect(await simulation.isAvailable()).toBe(true)
    findValue.mockResolvedValue('false')
    expect(await simulation.isAvailable()).toBe(false)
    findValue.mockResolvedValue(null)
    expect(await simulation.isAvailable()).toBe(false)
  })

  it('start while running rejects with simulationRunning', async () => {
    const simulation = create([createAction(async () => 'done')])
    await simulation.start()

    await expect(simulation.start()).rejects.toThrow('simulationRunning')
    await simulation.stop()
  })

  it('stop waits for the running tick and clears the timer', async () => {
    let finish: (value: 'done') => void = () => undefined
    const run = vi.fn().mockReturnValue(
      new Promise<'done'>((resolve) => {
        finish = resolve
      }),
    )
    const simulation = create([createAction(run)])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)

    let stopped = false
    const stopping = simulation.stop().then(() => {
      stopped = true
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(false)

    finish('done')
    await stopping
    expect(stopped).toBe(true)
    expect(simulation.status().running).toBe(false)

    await vi.advanceTimersByTimeAsync(9000)
    expect(run).toHaveBeenCalledTimes(1)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('stop waits for a base set build that is still running', async () => {
    let finishBuild: (users: []) => void = () => undefined
    vi.mocked(buildBaseSet).mockReturnValue(
      new Promise((resolve) => {
        finishBuild = resolve
      }),
    )
    const simulation = create([createAction(async () => 'done')])
    const starting = simulation.start()

    let stopped = false
    const stopping = simulation.stop().then(() => {
      stopped = true
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(false)

    finishBuild([])
    await starting
    await stopping
    expect(stopped).toBe(true)
    expect(simulation.status().running).toBe(false)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a start after a stop during the build runs one chain only', async () => {
    let finishFirst: (users: []) => void = () => undefined
    vi.mocked(buildBaseSet)
      .mockReturnValueOnce(
        new Promise((resolve) => {
          finishFirst = resolve
        }),
      )
      .mockResolvedValue([])
    const run = vi.fn().mockResolvedValue('done')
    const simulation = create([createAction(run)])

    const first = simulation.start()
    void simulation.stop()
    const second = simulation.start()
    // the second build waits for the first, as both would create the same users
    await vi.advanceTimersByTimeAsync(0)
    expect(buildBaseSet).toHaveBeenCalledTimes(1)
    finishFirst([])
    await first
    await second
    expect(buildBaseSet).toHaveBeenCalledTimes(2)

    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(2)
    await simulation.stop()
  })

  it('a start after a stop during a tick runs one chain only', async () => {
    let finishAction: (value: 'done') => void = () => undefined
    const run = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<'done'>((resolve) => {
          finishAction = resolve
        }),
      )
      .mockResolvedValue('done')
    const simulation = create([createAction(run)])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)

    void simulation.stop()
    await simulation.start()
    finishAction('done')
    await vi.advanceTimersByTimeAsync(0)

    expect(vi.getTimerCount()).toBe(1)
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(3)
    await simulation.stop()
  })

  it('a tick of a stopped run runs no action', async () => {
    let finishRead: (value: string) => void = () => undefined
    const run = vi.fn().mockResolvedValue('done')
    const simulation = create([createAction(run)])
    await simulation.start()
    findValue.mockReturnValueOnce(
      new Promise((resolve) => {
        finishRead = resolve
      }),
    )
    await vi.advanceTimersByTimeAsync(3000)

    const stopping = simulation.stop()
    finishRead('true')
    await stopping

    expect(run).not.toHaveBeenCalled()
  })

  it('a result of a tick of an earlier run is not counted toward the new run', async () => {
    let finishAction: (value: 'done') => void = () => undefined
    const run = vi
      .fn()
      .mockReturnValueOnce(
        new Promise<'done'>((resolve) => {
          finishAction = resolve
        }),
      )
      .mockResolvedValue('skipped')
    const simulation = create([createAction(run)])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(1)

    void simulation.stop()
    await simulation.start()
    finishAction('done')
    await vi.advanceTimersByTimeAsync(0)

    expect(simulation.status().counts).toEqual({})
    await simulation.stop()
  })

  it('stop waits for every tick still running, not only the newest', async () => {
    const finishers: (() => void)[] = []
    const run = vi.fn().mockImplementation(
      () =>
        new Promise<'done'>((resolve) => {
          finishers.push(() => {
            resolve('done')
          })
        }),
    )
    const simulation = create([createAction(run)])
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    void simulation.stop()
    await simulation.start()
    await vi.advanceTimersByTimeAsync(3000)
    expect(run).toHaveBeenCalledTimes(2)

    let stopped = false
    const stopping = simulation.stop().then(() => {
      stopped = true
    })
    finishers[1]()
    await vi.advanceTimersByTimeAsync(0)
    expect(stopped).toBe(false)

    finishers[0]()
    await stopping
    expect(stopped).toBe(true)
  })

  it('suspend refuses a start until its work settled and hands it the stop', async () => {
    const run = vi.fn().mockResolvedValue('done')
    const simulation = create([createAction(run)])
    await simulation.start()

    let refusal: unknown
    const result = await simulation.suspend(async (stop) => {
      await stop()
      refusal = await simulation.start().catch((error: unknown) => error)
      return 'archived'
    })

    expect(result).toBe('archived')
    expect(refusal).toEqual(new Error('simulationSuspended'))
    expect(simulation.status().running).toBe(false)
    await simulation.start()
    expect(simulation.status().running).toBe(true)
    await simulation.stop()
  })

  it('suspend leaves a running simulation alone until the work stops it', async () => {
    const simulation = create([createAction(async () => 'done')])
    await simulation.start()

    await expect(
      simulation.suspend(() => Promise.reject(new Error('refused'))),
    ).rejects.toThrow('refused')

    expect(simulation.status().running).toBe(true)
    await simulation.stop()
  })
})
