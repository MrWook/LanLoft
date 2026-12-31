import { describe, expect, it } from 'vitest'
import { isAllowedDownloadUrl } from './downloadUrl'

describe('isAllowedDownloadUrl', () => {
  it.each([
    'http://example.com/game.zip',
    'https://example.com/game.zip',
    'ftp://example.com/game.zip',
    'smb://nas/games',
    'steam://install/730',
    '\\\\nas\\games',
    '\\\\nas\\games\\maps',
  ])('accepts %s', (url) => {
    expect(isAllowedDownloadUrl(url)).toBe(true)
  })

  it.each([
    'javascript:alert(1)',
    'JAVASCRIPT:alert(1)',
    'data:text/html,x',
    'file:///etc/passwd',
    'example.com/game.zip',
    '\\nas\\games',
    '\\\\nas',
    'https://',
    '',
  ])('rejects %s', (url) => {
    expect(isAllowedDownloadUrl(url)).toBe(false)
  })
})
