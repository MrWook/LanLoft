import type { FastifyInstance } from 'fastify'
import FoodRunError from '../../../../services/foodRuns/FoodRunError'

// The food runs repository refuses with a FoodRunError, which answers as the custom error of its code
const rethrowFoodRunError = (
  fastify: FastifyInstance,
  error: unknown,
  origin: string,
): never => {
  if (error instanceof FoodRunError) {
    throw fastify.customErrors[error.code]({ origin })
  }

  throw error
}

export default rethrowFoodRunError
