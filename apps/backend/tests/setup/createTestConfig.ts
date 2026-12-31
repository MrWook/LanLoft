import type { Config } from '../../src/fastify/plugins/env'

interface TestConfigOptions {
  publicPath?: string
}

// Mirrors the defaults of src/fastify/plugins/env.ts, with a cheap bcrypt cost
// so password hashing does not slow the specs down.
export default function createTestConfig({
  publicPath = '/public',
}: TestConfigOptions = {}): Config {
  return {
    APP_PORT: 3000,
    APP_FRONTEND: 'http://localhost:2999',
    APP_MYSQL_DATABASE: 'test',
    APP_MYSQL_HOST: '127.0.0.1',
    APP_MYSQL_USER: 'test',
    APP_MYSQL_PASSWORD: 'test',
    APP_MYSQL_PORT: 3306,
    APP_ENV: 'test',
    APP_JWT_SECRET: 'test-secret',
    APP_STATIC: {
      jwt: {
        expiresInDays: 3,
        cookieName: 'authorization',
      },
      mysql: {
        charset: 'utf8mb4',
        timezone: 'Z',
        connectionLimit: 10,
        multipleStatements: true,
      },
      password: {
        hashValidTill: 24,
        hashLength: 4,
        strengthMin: 3,
      },
      headers: {
        request: [],
        methods: [],
      },
      publicPaths: {
        publicPath,
        filesPath: `${publicPath}/files`,
        imagesPath: `${publicPath}/images`,
      },
    },
  }
}
