import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the game search repository, the routes turn it into the custom error of its code
class GameSearchError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default GameSearchError
