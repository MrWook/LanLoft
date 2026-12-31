import { describe, expect, it } from 'vitest'
import getGameName from './getGameName'

describe('getGameName', () => {
  it('should return the display name of a known gamedig id', () => {
    expect(getGameName('7d2d')).toBe('7 Days to Die (2013)')
  })

  it('should return the given name when it is not a known gamedig id', () => {
    expect(getGameName('My custom game')).toBe('My custom game')
  })
})
