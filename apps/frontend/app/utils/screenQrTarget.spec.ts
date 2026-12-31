import { describe, expect, it } from 'vitest'
import screenQrTarget from './screenQrTarget'

describe('screenQrTarget', () => {
  it('encodes the origin as it is', () => {
    expect(screenQrTarget('http://localhost', false)).toEqual({
      url: 'http://localhost',
      label: 'http://localhost',
      isSignUp: false,
    })
  })

  it('leaves the query off a closed sign-up with a port', () => {
    expect(screenQrTarget('https://lan.example:6100', false)).toEqual({
      url: 'https://lan.example:6100',
      label: 'https://lan.example:6100',
      isSignUp: false,
    })
  })

  it('adds signUp=1 while sign-up is open', () => {
    expect(screenQrTarget('https://lan.example:6100', true)).toEqual({
      url: 'https://lan.example:6100/?signUp=1',
      label: 'https://lan.example:6100',
      isSignUp: true,
    })
  })
})
