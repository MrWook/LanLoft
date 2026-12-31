import { describe, expect, it } from 'vitest'
import { readConfig } from './config'

describe('readConfig', () => {
  it('lets a flag win over the env', () => {
    const config = readConfig(
      ['--url', 'https://flag.example', '--token', 'flag-token'],
      {
        LANLOFT_URL: 'https://env.example',
        LANLOFT_AGENT_TOKEN: 'env-token',
      },
    )

    expect(config).toEqual({ url: 'https://flag.example', token: 'flag-token' })
  })

  it('reads the env alone', () => {
    const config = readConfig([], {
      LANLOFT_URL: 'http://env.example',
      LANLOFT_AGENT_TOKEN: 'env-token',
    })

    expect(config).toEqual({ url: 'http://env.example', token: 'env-token' })
  })

  it('trims the token', () => {
    const config = readConfig([], {
      LANLOFT_URL: 'http://env.example',
      LANLOFT_AGENT_TOKEN: ' env-token\n',
    })

    expect(config.token).toBe('env-token')
  })

  it('throws on a token of spaces only', () => {
    expect(() =>
      readConfig(['--url', 'https://lan.example', '--token', '  '], {}),
    ).toThrow(/token/)
  })

  it('drops a trailing slash of the url', () => {
    const config = readConfig(
      ['--url', 'https://lan.example/', '--token', 'x'],
      {},
    )

    expect(config.url).toBe('https://lan.example')
  })

  it('throws on a missing token', () => {
    expect(() => readConfig(['--url', 'https://lan.example'], {})).toThrow(
      /token/,
    )
  })

  it('throws on a url that is not http or https', () => {
    expect(() => readConfig(['--url', 'ftp://x', '--token', 'x'], {})).toThrow(
      /url/,
    )
  })
})
