import type { FastifyInstance } from 'fastify'
import SettingsRepository from '../../db/repository/Settings'
import SimulationClient from './SimulationClient'
import buildBaseSet from './buildBaseSet'
import type { SimUser } from './simulatedUsers'
import { SIMULATION_ACTIONS } from './actions'
import type { SimulationAction } from './actions/types'

export const SIMULATION_INTERVAL_MS = 3000

export interface SimulationStatus {
  running: boolean
  startedAt: string | null
  counts: Record<string, number>
  refused: number
  errors: number
}

interface SimulationOptions {
  intervalMs?: number
  actions?: SimulationAction[]
  random?: () => number
}

// Runs one random action of a simulated user per interval, as a chain of timeouts so a slow action never overlaps
// the next one.
export default class PartySimulation {
  private readonly intervalMs: number

  private readonly actions: SimulationAction[]

  private readonly random: () => number

  private running = false

  private startedAt: string | null = null

  private counts: Record<string, number> = {}

  private refused = 0

  private errors = 0

  private users: SimUser[] = []

  private client: SimulationClient | null = null

  private timer: NodeJS.Timeout | null = null

  private ticks = new Set<Promise<void>>()

  private builds = new Set<Promise<SimUser[]>>()

  // changes with every start and stop, so a build or tick of an earlier run never touches the current one
  private runId = 0

  // While above 0 no start is let through, see suspend.
  private suspensions = 0

  constructor(
    private fastify: FastifyInstance,
    options: SimulationOptions = {},
  ) {
    this.intervalMs = options.intervalMs ?? SIMULATION_INTERVAL_MS
    this.actions = options.actions ?? SIMULATION_ACTIONS
    this.random = options.random ?? Math.random
  }

  // read from the table every time, so flipping it off takes effect without a restart
  async isAvailable(): Promise<boolean> {
    const value = await new SettingsRepository(this.fastify.db).findValue(
      'simulationAvailable',
    )
    return value === 'true'
  }

  async start(): Promise<void> {
    if (this.suspensions > 0) {
      throw this.fastify.customErrors.simulationSuspended()
    }
    if (this.running) {
      throw this.fastify.customErrors.simulationRunning()
    }
    // set before the awaits, so a second start during the build is refused as well
    this.running = true
    this.runId += 1
    const id = this.runId
    // A stop resets the state before it waits for the build of its run, so a start in between would build beside
    // that build, and both would create the same users, plan and items without a lock. The new build waits for it;
    // without one it starts at once, so a stop right after the start already finds it to wait for.
    if (this.builds.size > 0) {
      await Promise.allSettled([...this.builds])
      // a stop during the wait ended this run before it built anything
      if (this.runId !== id) {
        return
      }
    }
    const client = new SimulationClient(this.fastify)
    const build = buildBaseSet(this.fastify, client)
    // stop waits for the build, as the database must stay open while it writes
    this.builds.add(build)
    let users: SimUser[]
    try {
      users = await build
    } catch (error) {
      if (this.runId === id) {
        this.reset()
      }
      throw error
    } finally {
      this.builds.delete(build)
    }
    // a stop during the build has already reset the state, and a start after it owns the state now
    if (this.runId !== id) {
      return
    }
    this.client = client
    this.users = users
    this.startedAt = new Date().toISOString()
    this.counts = {}
    this.refused = 0
    this.errors = 0
    this.schedule(id)
  }

  async stop(): Promise<void> {
    this.reset()
    await Promise.allSettled([...this.builds, ...this.ticks])
  }

  // Runs work while no start is let through, and hands it the stop, which the work calls once it no longer wants to
  // leave the simulation running. The archive needs it: a start between its stop and its commit would build on the
  // simulated users it deletes, which the start still sees until the commit.
  async suspend<T>(
    work: (stop: () => Promise<void>) => Promise<T>,
  ): Promise<T> {
    this.suspensions += 1
    try {
      return await work(() => this.stop())
    } finally {
      this.suspensions -= 1
    }
  }

  status(): SimulationStatus {
    return {
      running: this.running,
      startedAt: this.startedAt,
      counts: { ...this.counts },
      refused: this.refused,
      errors: this.errors,
    }
  }

  private reset() {
    this.running = false
    this.runId += 1
    this.startedAt = null
    if (this.timer !== null) {
      clearTimeout(this.timer)
      this.timer = null
    }
  }

  private schedule(id: number) {
    this.timer = setTimeout(() => {
      this.timer = null
      const tick = this.tick(id).finally(() => {
        this.ticks.delete(tick)
      })
      this.ticks.add(tick)
    }, this.intervalMs)
  }

  private pickAction(): SimulationAction | null {
    const total = this.actions.reduce((sum, action) => sum + action.weight, 0)
    let remaining = this.random() * total
    for (const action of this.actions) {
      remaining -= action.weight
      if (remaining < 0) {
        return action
      }
    }
    return this.actions.at(-1) ?? null
  }

  private async tick(id: number) {
    try {
      const isAvailable = await this.isAvailable()
      if (this.runId !== id) {
        return
      }
      if (!isAvailable) {
        this.fastify.log.info(
          'The party simulation stops, as the setting switched it off',
        )
        this.reset()
        return
      }
      await this.runAction(id)
    } catch (error) {
      if (this.runId === id) {
        this.errors += 1
      }
      this.fastify.log.warn({ err: error }, 'A simulated action failed')
    }
    // the next tick only follows while the simulation was not stopped or restarted meanwhile
    if (this.runId === id) {
      this.schedule(id)
    }
  }

  private async runAction(id: number) {
    const action = this.pickAction()
    if (!action || !this.client) {
      return
    }
    const result = await action.run({
      fastify: this.fastify,
      client: this.client,
      users: this.users,
      random: this.random,
    })
    // the result of a tick that a stop and a start overtook belongs to no run any more
    if (result === 'skipped' || this.runId !== id) {
      return
    }
    if (result === 'done') {
      this.counts[action.name] = (this.counts[action.name] ?? 0) + 1
      return
    }
    if (result.statusCode >= 500) {
      this.errors += 1
      this.fastify.log.warn(
        { action: action.name, statusCode: result.statusCode },
        'A simulated action got a server error',
      )
      return
    }
    this.refused += 1
    this.fastify.log.debug(
      { action: action.name, statusCode: result.statusCode },
      'A simulated action was refused',
    )
  }
}
