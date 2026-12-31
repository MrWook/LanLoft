import { getUploadPaths, type Config } from '../../src/fastify/plugins/env'

interface TestConfigOptions {
  uploadPath?: string
}

// Mirrors the defaults of src/fastify/plugins/env.ts, with a cheap bcrypt cost
// so password hashing does not slow the specs down.
export default function createTestConfig({
  uploadPath = '/uploads',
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
    APP_UPLOAD_DIR: uploadPath,
    APP_VERSION: 'dev',
    APP_STATIC: {
      jwt: {
        expiresInDays: 3,
        cookieName: 'authorization',
      },
      mysql: {
        charset: 'utf8mb4',
        timezone: 'Z',
        connectionLimit: 10,
        multipleStatements: false,
      },
      password: {
        bcryptCost: 4,
      },
      headers: {
        request: [],
        methods: [],
      },
      assetsPath: '/assets',
      uploadPaths: getUploadPaths(uploadPath),
    },
  }
}
