import { describe, expect, it } from 'vitest'
import { ErrorCodes } from '../../../../fastify/errors/customErrors'
import FoodRunError from '../../../../services/foodRuns/FoodRunError'
import setupFastify from '../../../../../tests/setup/setupFastify'
import rethrowFoodRunError from './rethrowFoodRunError'

describe('rethrowFoodRunError', () => {
  it('should answer a food run error as the custom error of its code', async () => {
    const fastify = await setupFastify()

    expect(() =>
      rethrowFoodRunError(
        fastify,
        new FoodRunError(ErrorCodes.foodRunSharePaid),
        'foodRunsLines',
      ),
    ).toThrow(
      expect.objectContaining({
        statusCode: 409,
        code: ErrorCodes.foodRunSharePaid,
      }) as Error,
    )
  })

  it('should throw any other error as it is', async () => {
    const fastify = await setupFastify()
    const error = new Error('connection lost')

    expect(() => rethrowFoodRunError(fastify, error, 'foodRunsLines')).toThrow(
      error,
    )
  })
})
