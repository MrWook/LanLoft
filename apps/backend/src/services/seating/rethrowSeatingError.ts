import type { FastifyInstance } from 'fastify'
import SeatingError from './SeatingError'

// The seating repository refuses with a SeatingError, which answers as the custom error of its code
const rethrowSeatingError = (
  fastify: FastifyInstance,
  error: unknown,
  origin: string,
): never => {
  if (error instanceof SeatingError) {
    throw fastify.customErrors[error.code]({ origin })
  }

  throw error
}

export default rethrowSeatingError
