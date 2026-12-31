import { describe, expect, it } from 'vitest'
import { ErrorCodes, errors, findCustomErrorByCode } from './customErrors'

describe('customErrors', () => {
  it('should define exactly one error per error code', () => {
    const definedCodes = errors.map((entry) => entry.code)

    expect(definedCodes.sort()).toEqual(Object.values(ErrorCodes).sort())
  })

  it('should find an error definition by its code', () => {
    expect(findCustomErrorByCode(ErrorCodes.notFound)).toEqual({
      code: ErrorCodes.notFound,
      message: 'Page not found',
      httpCode: 404,
    })
  })
})
