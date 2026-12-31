import { describe, expect, it } from 'vitest'
import trustProxy from './trustProxy'

describe('trustProxy', () => {
  it.each([undefined, '', ' , '])('trusts no proxy for %j', (value) => {
    expect(trustProxy(value)).toBe(false)
  })

  it('trusts every listed address', () => {
    expect(trustProxy('172.31.250.10, 10.0.0.0/8')).toEqual([
      '172.31.250.10',
      '10.0.0.0/8',
    ])
  })
})
