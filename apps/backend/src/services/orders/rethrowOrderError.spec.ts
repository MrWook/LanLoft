import { describe, expect, it } from 'vitest'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import setupFastify from '../../../tests/setup/setupFastify'
import OrderError from './OrderError'
import rethrowOrderError from './rethrowOrderError'

describe('rethrowOrderError', () => {
  it('should answer an order error as the custom error of its code', async () => {
    const fastify = await setupFastify()

    expect(() =>
      rethrowOrderError(
        fastify,
        new OrderError(ErrorCodes.orderPaidByBalance),
        'ordersAdminUpdate',
      ),
    ).toThrow(
      expect.objectContaining({
        statusCode: 400,
        code: ErrorCodes.orderPaidByBalance,
      }) as Error,
    )
  })

  it('should throw any other error as it is', async () => {
    const fastify = await setupFastify()
    const error = new Error('connection lost')

    expect(() =>
      rethrowOrderError(fastify, error, 'ordersAdminUpdate'),
    ).toThrow(error)
  })
})
