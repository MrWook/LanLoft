import type { FastifyInstance } from 'fastify'
import type { SimulationActionName } from '@repo/shared/src/api/admin/simulation/simulation.schema'
import type SimulationClient from '../SimulationClient'
import type { SimUser } from '../simulatedUsers'

// 'skipped' when the state offered nothing to do, the status code of an answer that was not 2xx
export type ActionResult = 'done' | 'skipped' | { statusCode: number }

export interface ActionContext {
  fastify: FastifyInstance
  client: SimulationClient
  users: SimUser[]
  // every choice of an action goes through it, so a seeded run repeats itself
  random: () => number
}

export interface SimulationAction {
  name: SimulationActionName
  // how often the runner picks the action, relative to the others
  weight: number
  run(context: ActionContext): Promise<ActionResult>
}
