import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import pluginSensible from '@fastify/sensible'
import pluginEtag from '@fastify/etag'
import pluginCors from '@fastify/cors'
import pluginHelmet from '@fastify/helmet'
import pluginWebsocket from '@fastify/websocket'
import pluginRoutes from '@fastify/routes'
import pluginSwagger from '@fastify/swagger'
import pluginSwaggerUi from '@fastify/swagger-ui'
import pluginMultipart from '@fastify/multipart'
import pluginStatic from '@fastify/static'
import pluginJwt from '@fastify/jwt'
import pluginCookie from '@fastify/cookie'
import path from 'node:path'
import pluginCustomErrors from './customErrors'
import pluginEnv from './env'
import pluginDrizzle from './drizzle'
import pluginAuthentication from './authenticate/authentication'
import pluginCreateFile from './createFile'
import pluginLiveUpdates from './liveUpdates'

// Register plugins
const pluginRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(pluginEnv)
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  await fastify.register(pluginCustomErrors)
  await fastify.register(pluginEtag)

  await fastify.register(pluginCors, {
    origin: fastify.config.APP_FRONTEND,
    methods: fastify.config.APP_STATIC.headers.methods,
    allowedHeaders: fastify.config.APP_STATIC.headers.request,
    credentials: true,
  })
  await fastify.register(pluginHelmet, {
    crossOriginResourcePolicy: {
      policy: 'cross-origin',
    },
  })
  await fastify.register(pluginCookie)
  await fastify.register(pluginJwt, {
    cookie: {
      cookieName: fastify.config.APP_STATIC.jwt.cookieName,
      signed: false,
    },
    // as this is a simple app for lan parties, we don't need to be super secure with key files
    secret: fastify.config.APP_JWT_SECRET,
  })
  await fastify.register(pluginAuthentication)
  // TODO use one of the plugins cookie/session/securedSession
  // fastify.register(pluginCsrfProtection, { sessionPlugin: '@fastify/cookie' })
  await fastify.register(pluginWebsocket, {
    // the clients of the live updates only ever send a ping
    options: { maxPayload: 1024 },
  })
  await fastify.register(pluginLiveUpdates)
  await fastify.register(pluginRoutes)
  await fastify.register(pluginSwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'LanLoft API',
        description: 'LanLoft API Documentation',
        version: '1.0.0',
      },
      servers: [
        {
          url: 'http://localhost:3000',
          description: 'Development server',
        },
      ],
    },
  })
  await fastify.register(pluginSwaggerUi)
  await fastify.register(pluginMultipart, {
    attachFieldsToBody: true,
    sharedSchemaId: '#multipartSharedSchema',
    limits: {
      fileSize: 131100 * 1000, // is in bytes so 131100 bytes * 1000 are 1gb
    },
  })
  await fastify.register(pluginStatic, {
    root: path.join(__dirname, '..', '..', 'public'),
    prefix: '/public/',
  })

  await fastify.register(pluginDrizzle)
  await fastify.register(pluginCreateFile)
}

export default fastifyPlugin(pluginRegister)
