import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import envConfig from './env'

describe('env', () => {
  // A local apps/backend/.env fills every variable that is unset, but never one that is set, so the specs set the
  // variable they test to a value, an empty one included.
  beforeEach(() => {
    vi.stubEnv('APP_MYSQL_PASSWORD', 'mysql-password')
    vi.stubEnv('APP_JWT_SECRET', 'jwt-secret')
    vi.stubEnv('APP_ADMIN_INITIAL_PASSWORD', '')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  const loadConfig = async () => {
    const app = Fastify()
    try {
      await app.register(envConfig)
      await app.ready()
      return app.config
    } finally {
      await app.close()
    }
  }

  it('should start with the secrets set', async () => {
    const config = await loadConfig()

    expect(config.APP_MYSQL_PASSWORD).toBe('mysql-password')
    expect(config.APP_JWT_SECRET).toBe('jwt-secret')
  })

  it.each(['APP_MYSQL_PASSWORD', 'APP_JWT_SECRET'])(
    'should refuse to start with an empty %s',
    async (key) => {
      vi.stubEnv(key, '')

      await expect(loadConfig()).rejects.toThrow(key)
    },
  )

  it('should accept an initial admin password of 2 characters', async () => {
    vi.stubEnv('APP_ADMIN_INITIAL_PASSWORD', '12345678')

    const config = await loadConfig()

    expect(config.APP_ADMIN_INITIAL_PASSWORD).toBe('12345678')
  })

  it('should refuse an initial admin password shorter than 2 characters', async () => {
    vi.stubEnv('APP_ADMIN_INITIAL_PASSWORD', '1')

    await expect(loadConfig()).rejects.toThrow('APP_ADMIN_INITIAL_PASSWORD')
  })
  // Set to an empty value, as a local .env fills an unset one; empty counts as unset and leaves the sync off.
  it('APP_LAN_SERVER_DB_PATH is optional', async () => {
    vi.stubEnv('APP_LAN_SERVER_DB_PATH', '')

    const config = await loadConfig()

    expect(config.APP_LAN_SERVER_DB_PATH).toBe('')
  })
})
