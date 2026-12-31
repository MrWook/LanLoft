import { describe, expect, it } from 'vitest'
import { isBlockedAsMixedContent } from './isBlockedAsMixedContent'

describe('isBlockedAsMixedContent', () => {
  it.each([
    'http://stream.lan/live/lanloft.flv',
    'ws://stream.lan/live/lanloft.flv',
    ' HTTP://stream.lan/live/lanloft.flv',
  ])('should block %s on an https page', (url) => {
    expect(isBlockedAsMixedContent(url, 'https:')).toBe(true)
  })

  it.each([
    'https://stream.lan/live/lanloft.flv',
    'wss://stream.lan/live/lanloft.flv',
    '/live/lanloft.flv',
    '',
  ])('should let %s through on an https page', (url) => {
    expect(isBlockedAsMixedContent(url, 'https:')).toBe(false)
  })

  it('should let http through on an http page', () => {
    expect(
      isBlockedAsMixedContent('http://stream.lan/live/lanloft.flv', 'http:'),
    ).toBe(false)
  })
})
