import { describe, expect, it } from 'vitest'
import ensureError from './ensureError'

describe('ensureError', () => {
  it('should return Error instances unchanged', () => {
    const error = new TypeError('boom')

    expect(ensureError(error)).toBe(error)
  })

  it('should wrap a thrown string in an Error', () => {
    const error = ensureError('boom')

    expect(error).toBeInstanceOf(Error)
    expect(error.message).toBe('boom')
  })

  it.each([undefined, null, 42, { message: 'boom' }])(
    'should fall back to a generic message for %o',
    (value) => {
      const error = ensureError(value)

      expect(error).toBeInstanceOf(Error)
      expect(error.message).toBe('Unknown error')
    },
  )
})
