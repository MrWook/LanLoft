import { describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import { ErrorCodes } from '../errors/customErrors'
import type { ErrorBody } from '~/tests/utils/errorBody'

describe('customErrors plugin', () => {
  it('should decorate a factory for every error code', async () => {
    const app = await setupFastify()

    expect(Object.keys(app.customErrors).sort()).toEqual(
      Object.values(ErrorCodes).sort(),
    )
  })

  it('should use the configured http code', async () => {
    const app = await setupFastify()

    const error = app.customErrors.accessDenied()

    expect(error.statusCode).toBe(403)
    expect(error.message).toBe('Your are not allowed to use this route')
    expect(error).toMatchObject({ code: ErrorCodes.accessDenied })
  })

  it('should default to 400 when no http code is configured', async () => {
    const app = await setupFastify()

    expect(app.customErrors.loginInvalid().statusCode).toBe(400)
  })

  it('should attach the extra data to the error', async () => {
    const app = await setupFastify()

    const error = app.customErrors.notFound({
      origin: 'test',
      data: { id: 1 },
    })

    expect(error).toMatchObject({
      code: ErrorCodes.notFound,
      origin: 'test',
      data: { id: 1 },
    })
  })

  it('should answer with status, message and code when thrown in a route', async () => {
    const app = await setupFastify()
    app.get('/throws', { config: { name: 'throws' } }, async () => {
      throw app.customErrors.superUserDelete({ origin: 'test' })
    })

    const response = await app.inject({ method: 'GET', url: '/throws' })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({
      statusCode: 400,
      code: ErrorCodes.superUserDelete,
      error: 'Bad Request',
      message: 'Cannot delete superuser',
    })
  })

  it('should keep the code for routes with the shared error response schema', async () => {
    const app = await setupFastify()
    app.get(
      '/throws',
      {
        config: { name: 'throws' },
        schema: { response: { 404: { $ref: 'HttpError' } } },
      },
      async () => {
        throw app.customErrors.userNotFound({ origin: 'test' })
      },
    )

    const response = await app.inject({ method: 'GET', url: '/throws' })

    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.userNotFound)
  })

  it('should hide the message of unexpected errors', async () => {
    const app = await setupFastify()
    app.get('/throws', { config: { name: 'throws' } }, async () => {
      throw new Error("Unknown column 'gameServers.id' in 'where clause'")
    })

    const response = await app.inject({ method: 'GET', url: '/throws' })

    expect(response.statusCode).toBe(500)
    expect(response.json()).toMatchObject({
      code: ErrorCodes.serverError,
      message: 'The server encountered an error',
    })
    expect(response.body).not.toContain('gameServers')
  })

  it('should keep the code of a custom error of 500 or more', async () => {
    const app = await setupFastify()
    app.post('/throws', { config: { name: 'throws' } }, async () => {
      throw app.customErrors.restoreIncomplete({ origin: 'test' })
    })

    const response = await app.inject({ method: 'POST', url: '/throws' })

    expect(response.statusCode).toBe(500)
    expect(response.json<ErrorBody>().code).toBe(ErrorCodes.restoreIncomplete)
  })

  it('should keep the message of validation errors', async () => {
    const app = await setupFastify()
    app.get(
      '/validated',
      {
        config: { name: 'validated' },
        schema: {
          querystring: {
            type: 'object',
            required: ['id'],
            properties: { id: { type: 'number' } },
          },
        },
      },
      async () => 'ok',
    )

    const response = await app.inject({ method: 'GET', url: '/validated' })

    expect(response.statusCode).toBe(400)
    expect(response.json<ErrorBody>().message).toContain('id')
  })

  it('should answer unknown routes with the not found error', async () => {
    const app = await setupFastify()

    const response = await app.inject({ method: 'GET', url: '/missing' })

    expect(response.statusCode).toBe(404)
    expect(response.json()).toMatchObject({
      code: ErrorCodes.notFound,
      message: 'Page not found',
    })
  })
})
