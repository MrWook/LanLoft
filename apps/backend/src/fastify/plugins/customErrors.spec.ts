import { describe, expect, it } from 'vitest'
import setupFastify from '../../../tests/setup/setupFastify'
import { ErrorCodes } from '../errors/customErrors'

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
    expect(error).toMatchObject({ type: ErrorCodes.accessDenied })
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
      type: ErrorCodes.notFound,
      origin: 'test',
      data: { id: 1 },
    })
  })

  it('should answer with status and message when thrown in a route', async () => {
    const app = await setupFastify()
    app.get('/throws', { config: { name: 'throws' } }, async () => {
      throw app.customErrors.superUserDelete({ origin: 'test' })
    })

    const response = await app.inject({ method: 'GET', url: '/throws' })

    expect(response.statusCode).toBe(400)
    expect(response.json().message).toBe('Cannot delete superuser')
  })
})
