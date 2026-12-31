import { describe, expect, it } from 'vitest'
import { generateAgentToken } from './generateAgentToken'

describe('generateAgentToken', () => {
  it('answers 43 url-safe characters', () => {
    expect(generateAgentToken()).toMatch(/^[A-Za-z0-9_-]{43}$/)
  })

  it('answers another token each time', () => {
    expect(generateAgentToken()).not.toBe(generateAgentToken())
  })
})
