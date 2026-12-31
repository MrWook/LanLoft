import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import config from './config'

const nuxtEnv = () => {
  return Object.fromEntries(
    Object.entries(process.env).filter(([key]) => key.startsWith('NUXT_')),
  )
}

describe('config plugin', () => {
  let originalEnv: NodeJS.ProcessEnv

  beforeEach(() => {
    originalEnv = process.env
    // Without the LAN_LOFT_ variables of the shell the specs run in
    process.env = Object.fromEntries(
      Object.entries(originalEnv).filter(
        ([key]) => !key.startsWith('LAN_LOFT_'),
      ),
    )
  })

  afterEach(() => {
    process.env = originalEnv
  })

  it('should point the runtime config to the local servers by default', () => {
    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_API_URL: 'http://localhost:3000',
      NUXT_PUBLIC_BASE_URL: 'http://localhost:2999',
      NUXT_PUBLIC_LIVE_STREAM_URL: 'ws://localhost:8000',
      NUXT_API_URL: 'http://localhost:3000',
      NUXT_BASE_URL: 'http://localhost:2999',
      NUXT_LIVE_STREAM_URL: 'ws://localhost:8000',
    })
  })

  it('should give the browser the public and the server the internal api url', () => {
    process.env.LAN_LOFT_PUBLIC_API_URL = 'https://api.lan.party'
    process.env.LAN_LOFT_API_URL = 'http://backend:3000'

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_API_URL: 'https://api.lan.party',
      NUXT_API_URL: 'http://backend:3000',
    })
  })

  it.each([
    ['PUBLIC_', 'https://api.lan.party'],
    ['', 'http://backend:3000'],
  ])('should derive the %sfile urls from the api url', (type, apiUrl) => {
    process.env.LAN_LOFT_PUBLIC_API_URL = 'https://api.lan.party'
    process.env.LAN_LOFT_API_URL = 'http://backend:3000'

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      [`NUXT_${type}PUBLIC_URL`]: `${apiUrl}/public`,
      [`NUXT_${type}STATIC_URL`]: `${apiUrl}/public/files`,
      [`NUXT_${type}IMAGE_URL`]: `${apiUrl}/public/images`,
      [`NUXT_${type}IMAGE_NOT_FOUND`]: `${apiUrl}/public/images/image-not-found.png`,
      [`NUXT_${type}FILES_URL`]: `${apiUrl}/api/files`,
    })
  })

  it('should share the base and the live stream url with both sides', () => {
    process.env.LAN_LOFT_BASE_URL = 'https://lan.party'
    process.env.LAN_LOFT_LIVE_STREAM_URL = 'wss://stream.lan.party'

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_BASE_URL: 'https://lan.party',
      NUXT_PUBLIC_I18N_BASE_URL: 'https://lan.party',
      NUXT_PUBLIC_LIVE_STREAM_URL: 'wss://stream.lan.party',
      NUXT_BASE_URL: 'https://lan.party',
      NUXT_I18N_BASE_URL: 'https://lan.party',
      NUXT_LIVE_STREAM_URL: 'wss://stream.lan.party',
    })
  })
})
