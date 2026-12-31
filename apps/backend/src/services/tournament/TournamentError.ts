import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the tournament engine and services, the routes turn it into the custom error of its code
class TournamentError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default TournamentError
