import type { FastifyPluginAsync } from 'fastify'
import fastifyEnv from '@fastify/env'
import fastifyPlugin from 'fastify-plugin'
import path from 'node:path'
import { PASSWORD_MIN_LENGTH } from '@repo/shared/src/api/admin/users/createUser.schema'

export enum EnvironmentKey {
  APP_PORT = 'APP_PORT',
  APP_FRONTEND = 'APP_FRONTEND',
  APP_MYSQL_DATABASE = 'APP_MYSQL_DATABASE',
  APP_MYSQL_HOST = 'APP_MYSQL_HOST',
  APP_MYSQL_USER = 'APP_MYSQL_USER',
  APP_MYSQL_PASSWORD = 'APP_MYSQL_PASSWORD',
  APP_MYSQL_PORT = 'APP_MYSQL_PORT',
  APP_ENV = 'APP_ENV',
  APP_STATIC = 'APP_STATIC',
  APP_JWT_SECRET = 'APP_JWT_SECRET',
  APP_UPLOAD_DIR = 'APP_UPLOAD_DIR',
  APP_ADMIN_INITIAL_PASSWORD = 'APP_ADMIN_INITIAL_PASSWORD',
  APP_VAPID_PUBLIC_KEY = 'APP_VAPID_PUBLIC_KEY',
  APP_VAPID_PRIVATE_KEY = 'APP_VAPID_PRIVATE_KEY',
  APP_VAPID_SUBJECT = 'APP_VAPID_SUBJECT',
  APP_LAN_SERVER_DB_PATH = 'APP_LAN_SERVER_DB_PATH',
  APP_VERSION = 'APP_VERSION',
}

export interface APP_STATIC {
  jwt: {
    expiresInDays: number
    cookieName: string
  }
  mysql: {
    charset: string
    timezone: string
    connectionLimit: number
    multipleStatements: boolean
  }
  password: {
    bcryptCost: number
  }
  headers: {
    request: string[]
    methods: string[]
  }
  // the assets shipped with the app, served below /public/ next to the uploads
  assetsPath: string
  // stored file paths are relative to uploadPath, see plugins/createFile.ts
  uploadPaths: UploadPaths
}

export interface UploadPaths {
  uploadPath: string
  filesPath: string
  imagesPath: string
  // The pictures of the help desk tickets. The folder is hidden (a dot), so the static route of the uploads never
  // serves it; only the route of the ticket does, after it checked who asks.
  helpDeskPath: string
  // where an upload is streamed to while its request is still arriving
  incomingPath: string
}

export interface Config {
  [EnvironmentKey.APP_PORT]: number
  [EnvironmentKey.APP_FRONTEND]: string
  [EnvironmentKey.APP_MYSQL_DATABASE]: string
  [EnvironmentKey.APP_MYSQL_HOST]: string
  [EnvironmentKey.APP_MYSQL_USER]: string
  [EnvironmentKey.APP_MYSQL_PASSWORD]: string
  [EnvironmentKey.APP_MYSQL_PORT]: number
  [EnvironmentKey.APP_ENV]: string
  [EnvironmentKey.APP_JWT_SECRET]: string
  [EnvironmentKey.APP_UPLOAD_DIR]: string
  [EnvironmentKey.APP_ADMIN_INITIAL_PASSWORD]?: string
  [EnvironmentKey.APP_VAPID_PUBLIC_KEY]?: string
  [EnvironmentKey.APP_VAPID_PRIVATE_KEY]?: string
  [EnvironmentKey.APP_VAPID_SUBJECT]?: string
  [EnvironmentKey.APP_LAN_SERVER_DB_PATH]?: string
  [EnvironmentKey.APP_VERSION]: string
  [EnvironmentKey.APP_STATIC]: APP_STATIC
}

// The upload folders below APP_UPLOAD_DIR, apart from the assets in src/public, so a volume mounted for the uploads
// doesn't hide the assets of the image
export const getUploadPaths = (uploadPath: string): UploadPaths => ({
  uploadPath,
  filesPath: path.join(uploadPath, 'files'),
  imagesPath: path.join(uploadPath, 'images'),
  helpDeskPath: path.join(uploadPath, '.private', 'help-desk'),
  incomingPath: path.join(uploadPath, '.incoming'),
})

// both from the location of this file, so they don't depend on the working directory the backend was started from
const backendPath = path.join(__dirname, '..', '..', '..')
const assetsPath = path.join(backendPath, 'src', 'public')
// Web Push is on only when all three VAPID keys are set, see services/notifications/getVapidConfig.ts; the lan-server
// sync runs only with a database path, see createServer.ts
const OPTIONAL_KEYS = new Set<string>([
  EnvironmentKey.APP_ADMIN_INITIAL_PASSWORD,
  EnvironmentKey.APP_VAPID_PUBLIC_KEY,
  EnvironmentKey.APP_VAPID_PRIVATE_KEY,
  EnvironmentKey.APP_VAPID_SUBJECT,
  EnvironmentKey.APP_LAN_SERVER_DB_PATH,
])
const schema = {
  type: 'object',
  required: Object.keys(EnvironmentKey).filter(
    (key) => !OPTIONAL_KEYS.has(key),
  ),
  properties: {
    APP_STATIC: {
      type: 'object',
      default: {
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
          bcryptCost: 12,
        },
        headers: {
          request: ['X-Requested-With', 'content-type', 'Authorization'],
          methods: ['GET', 'POST', 'OPTIONS', 'PUT', 'PATCH', 'DELETE'],
        },
        assetsPath,
      },
    },
    APP_PORT: {
      type: 'number',
      default: 6101,
    },
    APP_FRONTEND: {
      type: 'string',
      default: 'http://localhost:6100',
    },
    APP_MYSQL_DATABASE: {
      type: 'string',
      default: 'orga',
    },
    APP_MYSQL_HOST: {
      type: 'string',
      default: '127.0.0.1',
    },
    APP_MYSQL_USER: {
      type: 'string',
      default: 'orga',
    },
    // no default and not empty, so the server refuses to start without it instead of running with a well-known secret
    APP_MYSQL_PASSWORD: {
      type: 'string',
      minLength: 1,
    },
    APP_MYSQL_PORT: {
      type: 'number',
      default: 3309,
    },
    // no default and not empty, so the server refuses to start without it instead of running with a well-known secret
    APP_JWT_SECRET: {
      type: 'string',
      minLength: 1,
    },
    APP_ENV: {
      type: 'string',
      default: 'local',
    },
    APP_UPLOAD_DIR: {
      type: 'string',
      default: path.join(backendPath, 'uploads'),
    },
    // the password of the admin the seed creates on an empty database, see db/seeds/seedUsers.ts; empty (as
    // docker-compose.yml passes it when unset) or at least as long as any other password
    APP_ADMIN_INITIAL_PASSWORD: {
      type: 'string',
      pattern: `^(|.{${PASSWORD_MIN_LENGTH},})$`,
    },
    // empty as docker-compose.yml passes them when unset, which leaves push off
    APP_VAPID_PUBLIC_KEY: { type: 'string' },
    APP_VAPID_PRIVATE_KEY: { type: 'string' },
    // a mailto: or https: url, which the push services use to reach the operator
    APP_VAPID_SUBJECT: { type: 'string' },
    // the lan-server's players.db, read-only; empty or unset leaves the sync off, see helper/LanServerSync.ts
    APP_LAN_SERVER_DB_PATH: { type: 'string' },
    // the release the image was built from, set by the Dockerfile; 'dev' for a local run
    APP_VERSION: { type: 'string', default: 'dev' },
  },
}
const envConfig: FastifyPluginAsync = async (fastify) => {
  await fastify.register(fastifyEnv, {
    confKey: 'config',
    schema,
    dotenv: true,
  })
  // a copy, as the schema's default object is shared by every server of the process
  fastify.config.APP_STATIC = {
    ...fastify.config.APP_STATIC,
    uploadPaths: getUploadPaths(path.resolve(fastify.config.APP_UPLOAD_DIR)),
  }
}

export default fastifyPlugin(envConfig)
