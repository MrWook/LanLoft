import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the restaurants repository, the routes turn it into the custom error of its code
class RestaurantError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default RestaurantError
