import type { FastifyInstance, FastifyRequest } from 'fastify'
import FoodRunRepository, {
  type FoodRun,
} from '../../../../db/repository/FoodRuns'
import { auditRequest } from '../../../../services/auditLog/auditContext'
import canManageFoodRun, { type RequestUser } from './canManageFoodRun'

// Loads the run for a change that only someone who manages it may make
const loadManagedRun = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  user: RequestUser,
  id: number,
  origin: string,
): Promise<FoodRun> => {
  const run = await new FoodRunRepository(fastify.db).get(id)
  if (!run) {
    throw fastify.customErrors.notFound({ origin })
  }

  const isManager = await canManageFoodRun(
    fastify.db,
    user,
    run.host?.id ?? null,
  )
  if (!isManager) {
    throw fastify.customErrors.accessDenied({ origin })
  }

  // The routes belong to the attendees, but a manager acting on someone else's run is staff doing it, and send and
  // cancel move their money.
  if (user?.userId !== run.host?.id) {
    auditRequest(request, { targetId: run.id, scope: 'staff' })
  }

  return run
}

export default loadManagedRun
