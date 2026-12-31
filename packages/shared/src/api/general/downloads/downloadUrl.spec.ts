import { describe, expect, it } from 'vitest'
import {
  downloadHref,
  isAllowedDownloadUrl,
  isOpenableDownloadUrl,
} from './downloadUrl'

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

describe('isOpenableDownloadUrl', () => {
  it.each([
    'http://example.com/game.zip',
    'HTTPS://example.com/game.zip',
    'steam://install/730',
  ])('accepts %s', (url) => {
    expect(isOpenableDownloadUrl(url)).toBe(true)
  })

  it.each([
    'ftp://example.com/game.zip',
    'smb://nas/games',
    '\\\\nas\\games',
    'javascript:alert(1)',
    'https://',
    '',
  ])('rejects %s', (url) => {
    expect(isOpenableDownloadUrl(url)).toBe(false)
  })
})

describe('downloadHref', () => {
  it('picks file, go or the plain link', () => {
    expect(
      downloadHref({ id: 3, filePath: '/files/game.zip', url: null }),
    ).toEqual({ href: '/api/general/downloads/3/file', isCopied: false })
    expect(
      downloadHref({ id: 4, filePath: null, url: 'https://example.com/g.zip' }),
    ).toEqual({ href: '/api/general/downloads/4/go', isCopied: false })
    expect(
      downloadHref({ id: 5, filePath: null, url: 'steam://install/730' }),
    ).toEqual({ href: '/api/general/downloads/5/go', isCopied: false })
    expect(
      downloadHref({ id: 6, filePath: null, url: 'smb://nas/games' }),
    ).toEqual({ href: 'smb://nas/games', isCopied: true })
    expect(
      downloadHref({ id: 7, filePath: null, url: '\\\\nas\\games' }),
    ).toEqual({ href: '\\\\nas\\games', isCopied: true })
  })
})
