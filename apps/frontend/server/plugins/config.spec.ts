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
      NUXT_PUBLIC_API_URL: 'http://localhost:6101',
      NUXT_PUBLIC_I18N_BASE_URL: 'http://localhost:6100',
      NUXT_API_URL: 'http://localhost:6101',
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
      [`NUXT_${type}IMAGE_URL`]: `${apiUrl}/public/images`,
      [`NUXT_${type}IMAGE_NOT_FOUND`]: `${apiUrl}/public/images/image-not-found.png`,
    })
  })

  it('should give the browser urls relative to the page when the proxy serves the backend on the same host', () => {
    process.env.LAN_LOFT_PUBLIC_API_URL = ''
    process.env.LAN_LOFT_PUBLIC_BASE_URL = ''

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_API_URL: '',
      NUXT_PUBLIC_IMAGE_URL: '/public/images',
      NUXT_PUBLIC_I18N_BASE_URL: '',
    })
  })

  it('should give i18n the public base url', () => {
    process.env.LAN_LOFT_BASE_URL = 'http://frontend:2999'
    process.env.LAN_LOFT_PUBLIC_BASE_URL = 'https://lan.party'

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_I18N_BASE_URL: 'https://lan.party',
    })
    expect(nuxtEnv()).not.toHaveProperty('NUXT_I18N_BASE_URL')
  })

  it('should fall back to the base url without a public one', () => {
    process.env.LAN_LOFT_BASE_URL = 'https://lan.party'

    config({} as never)

    expect(nuxtEnv()).toMatchObject({
      NUXT_PUBLIC_I18N_BASE_URL: 'https://lan.party',
    })
  })
})
