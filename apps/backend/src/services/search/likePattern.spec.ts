import { describe, expect, it } from 'vitest'
import toLikePattern from './likePattern'

describe('toLikePattern', () => {
  it('should escape the wildcards and the escape character', () => {
    expect(toLikePattern('50%_a\\')).toBe('%50\\%\\_a\\\\%')
  })

  it('should wrap a plain text so that it is found anywhere', () => {
    expect(toLikePattern('abc')).toBe('%abc%')
  })
})
