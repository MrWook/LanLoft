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

    expect(config).toEqual({
      url: 'https://flag.example',
      token: 'flag-token',
      poll: true,
      downloads: null,
    })
  })

  it('reads the env alone', () => {
    const config = readConfig([], {
      LANLOFT_URL: 'http://env.example',
      LANLOFT_AGENT_TOKEN: 'env-token',
    })

    expect(config).toEqual({
      url: 'http://env.example',
      token: 'env-token',
      poll: true,
      downloads: null,
    })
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

  it('keeps the poll on by default', () => {
    const config = readConfig(
      ['--url', 'https://lan.example', '--token', 'x'],
      {},
    )

    expect(config.poll).toBe(true)
    expect(config.downloads).toBeNull()
  })

  it('switches the poll off with --no-poll or LANLOFT_POLL', () => {
    const base = ['--url', 'https://lan.example', '--token', 'x']
    const downloads = ['--downloads', '--public-url', 'http://10.0.0.5:8080']

    expect(readConfig([...base, ...downloads, '--no-poll'], {}).poll).toBe(
      false,
    )
    expect(
      readConfig([...base, ...downloads], { LANLOFT_POLL: 'false' }).poll,
    ).toBe(false)
  })

  it('reads --downloads with --folder, --port and --public-url', () => {
    const config = readConfig(
      [
        '--url',
        'https://lan.example',
        '--token',
        'x',
        '--downloads',
        '--folder',
        '/srv/files',
        '--port',
        '8081',
        '--public-url',
        'http://10.0.0.5:8081/',
      ],
      {},
    )

    expect(config.downloads).toEqual({
      folder: '/srv/files',
      port: 8081,
      publicUrl: 'http://10.0.0.5:8081',
    })
  })

  it('reads the downloads from the env', () => {
    const config = readConfig([], {
      LANLOFT_URL: 'https://lan.example',
      LANLOFT_AGENT_TOKEN: 'x',
      LANLOFT_DOWNLOADS: 'true',
      LANLOFT_FOLDER: '/srv/files',
      LANLOFT_PUBLIC_URL: 'http://10.0.0.5:8080',
    })

    expect(config.downloads).toEqual({
      folder: '/srv/files',
      port: 8080,
      publicUrl: 'http://10.0.0.5:8080',
    })
  })

  it('refuses --downloads without --public-url', () => {
    expect(() =>
      readConfig(
        ['--url', 'https://lan.example', '--token', 'x', '--downloads'],
        {},
      ),
    ).toThrow(/public-url/)
  })

  it('refuses a port that is no port', () => {
    expect(() =>
      readConfig(
        [
          '--url',
          'https://lan.example',
          '--token',
          'x',
          '--downloads',
          '--public-url',
          'http://10.0.0.5',
          '--port',
          '70000',
        ],
        {},
      ),
    ).toThrow(/port/)
  })

  it('refuses a start without any role', () => {
    expect(() =>
      readConfig(
        ['--url', 'https://lan.example', '--token', 'x', '--no-poll'],
        {},
      ),
    ).toThrow(/At least one/)
  })
})
