import { describe, expect, it } from 'vitest'
import { ErrorCodes, errors } from './customErrors'

describe('customErrors', () => {
  it('should define exactly one error per error code', () => {
    expect(Object.keys(errors).sort()).toEqual(Object.values(ErrorCodes).sort())
  })

  it('should define the not found error as 404', () => {
    expect(errors[ErrorCodes.notFound]).toEqual({
      message: 'Page not found',
      httpCode: 404,
    })
  })
})
