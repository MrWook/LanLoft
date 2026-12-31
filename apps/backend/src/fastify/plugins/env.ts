import type { FastifyPluginAsync } from 'fastify'
import fastifyEnv from '@fastify/env'
import fastifyPlugin from 'fastify-plugin'
import { readFileSync } from 'node:fs'
import path from 'node:path'

export enum EnvironmentKey {
  APP_PORT = 'APP_PORT',
  APP_FRONTEND = 'APP_FRONTEND',
  APP_MYSQL_DATABASE = 'APP_MYSQL_DATABASE',
  APP_MYSQL_HOST = 'APP_MYSQL_HOST',
  APP_MYSQL_USER = 'APP_MYSQL_USER',
  APP_MYSQL_PASSWORD = 'APP_MYSQL_PASSWORD',
  APP_MYSQL_PORT = 'APP_MYSQL_PORT',
  APP_PASSWORD_HASH_SECRET = 'APP_PASSWORD_HASH_SECRET',
  APP_ENV = 'APP_ENV',
  APP_STATIC = 'APP_STATIC',
}

export interface APP_STATIC {
  jwt: {
    expiresInDays: number
    cookieName: string
    secret: {
      public: string
      private: string
    }
  }
  mysql: {
    charset: string
    timezone: string
    connectionLimit: number
    multipleStatements: boolean
  }
  password: {
    hashValidTill: number
    hashLength: number
    strengthMin: number
  }
  headers: {
    request: string[]
    methods: string[]
  }
  publicPaths: {
    publicPath: string
    filesPath: string
    imagesPath: string
  }
}

export interface Config {
  [EnvironmentKey.APP_PORT]: number
  [EnvironmentKey.APP_FRONTEND]: string
  [EnvironmentKey.APP_MYSQL_DATABASE]: string
  [EnvironmentKey.APP_MYSQL_HOST]: string
  [EnvironmentKey.APP_MYSQL_USER]: string
  [EnvironmentKey.APP_MYSQL_PASSWORD]: string
  [EnvironmentKey.APP_MYSQL_PORT]: number
  [EnvironmentKey.APP_PASSWORD_HASH_SECRET]: string
  [EnvironmentKey.APP_ENV]: string
  [EnvironmentKey.APP_STATIC]: APP_STATIC
}

const readDefaultJwtSignatures = () => {
  const filePath = path.join(__dirname, 'authenticate')
  const privateKey = readFileSync(path.join(filePath, 'private.pem'), 'utf-8')
  const publicKey = readFileSync(path.join(filePath, 'public.pem'), 'utf-8')

  return {
    privateKey,
    publicKey,
  }
}
const { privateKey, publicKey } = readDefaultJwtSignatures()

const getPaths = () => {
  const publicPath = path.join(process.env.PWD ?? '', 'src', 'public')
  const filesPath = `${publicPath}/files`
  const imagesPath = `${publicPath}/images`

  return {
    publicPath,
    filesPath,
    imagesPath,
  }
}
const schema = {
  type: 'object',
  required: Object.keys(EnvironmentKey),
  properties: {
    APP_STATIC: {
      type: 'object',
      default: {
        jwt: {
          expiresInDays: 3,
          cookieName: 'authorization',
          secret: {
            public: publicKey,
            private: privateKey,
          },
        },
        mysql: {
          charset: 'utf8mb4',
          timezone: 'Z',
          connectionLimit: 10,
          multipleStatements: true,
        },
        password: {
          hashValidTill: 24,
          hashLength: 12,
          strengthMin: 3,
        },
        headers: {
          request: ['X-Requested-With', 'content-type', 'Authorization'],
          methods: ['GET', 'POST', 'OPTIONS', 'PUT', 'PATCH', 'DELETE'],
        },
        rootPath: 3,
        publicPaths: getPaths(),
      },
    },
    APP_PORT: {
      type: 'number',
      default: 1337,
    },
    APP_FRONTEND: {
      type: 'string',
      default: 'http://localhost:2999',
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
    APP_MYSQL_PASSWORD: {
      type: 'string',
      default: 'abced12345',
    },
    APP_MYSQL_PORT: {
      type: 'number',
      default: 3309,
    },
    APP_PASSWORD_HASH_SECRET: {
      type: 'string',
      default: '***REMOVED***',
    },
    APP_ENV: {
      type: 'string',
      default: 'local',
    },
  },
}
const envConfig: FastifyPluginAsync = async (fastify) => {
  await fastify.register(fastifyEnv, {
    confKey: 'config',
    schema,
    dotenv: true,
  })
}

export default fastifyPlugin(envConfig)
