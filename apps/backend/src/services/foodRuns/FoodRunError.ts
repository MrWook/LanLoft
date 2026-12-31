import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the food runs repository, the routes turn it into the custom error of its code
class FoodRunError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default FoodRunError
