import type { FastifyInstance } from 'fastify'
import GameSearchError from './GameSearchError'

// The game search repository refuses with a GameSearchError, which answers as the custom error of its code
const rethrowGameSearchError = (
  fastify: FastifyInstance,
  error: unknown,
  origin: string,
): never => {
  if (error instanceof GameSearchError) {
    throw fastify.customErrors[error.code]({ origin })
  }

  throw error
}

export default rethrowGameSearchError
