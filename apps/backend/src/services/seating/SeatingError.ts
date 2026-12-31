import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the seating repository, the routes turn it into the custom error of its code
class SeatingError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default SeatingError
