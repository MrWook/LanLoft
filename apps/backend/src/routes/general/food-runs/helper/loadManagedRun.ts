import type { FastifyInstance } from 'fastify'
import FoodRunRepository, {
  type FoodRun,
} from '../../../../db/repository/FoodRuns'
import canManageFoodRun, { type RequestUser } from './canManageFoodRun'

// Loads the run for a change that only someone who manages it may make
const loadManagedRun = async (
  fastify: FastifyInstance,
  user: RequestUser,
  id: number,
  origin: string,
): Promise<FoodRun> => {
  const run = await new FoodRunRepository(fastify.db).get(id)
  if (!run) {
    throw fastify.customErrors.notFound({ origin })
  }

  if (!(await canManageFoodRun(fastify.db, user, run.host?.id ?? null))) {
    throw fastify.customErrors.accessDenied({ origin })
  }

  return run
}

export default loadManagedRun
