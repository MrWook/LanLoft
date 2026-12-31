import type { FastifyInstance } from 'fastify'
import TournamentError from '../../../../services/tournament/TournamentError'

// The engine and the repositories refuse with a TournamentError, which answers as the custom error of its code
const rethrowTournamentError = (
  fastify: FastifyInstance,
  error: unknown,
  origin: string,
): never => {
  if (error instanceof TournamentError) {
    throw fastify.customErrors[error.code]({ origin })
  }

  throw error
}

export default rethrowTournamentError
