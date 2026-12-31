import type { ErrorCodes } from '../../fastify/errors/customErrors'

// Thrown by the orders repository, the routes turn it into the custom error of its code
class OrderError extends Error {
  constructor(readonly code: ErrorCodes) {
    super(code)
  }
}

export default OrderError
