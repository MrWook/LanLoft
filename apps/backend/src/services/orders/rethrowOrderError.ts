import type { FastifyInstance } from 'fastify'
import OrderError from './OrderError'

// The orders repository refuses with an OrderError, which answers as the custom error of its code
const rethrowOrderError = (
  fastify: FastifyInstance,
  error: unknown,
  origin: string,
): never => {
  if (error instanceof OrderError) {
    throw fastify.customErrors[error.code]({ origin })
  }

  throw error
}

export default rethrowOrderError
