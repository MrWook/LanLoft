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
import pluginRateLimit from '@fastify/rate-limit'
import pluginCustomErrors from './customErrors'
import pluginRestoreGuard from './restoreGuard'
import pluginEnv from './env'
import pluginDrizzle from './drizzle'
import pluginAuthentication from './authenticate/authentication'
import pluginSessionEpoch from './authenticate/sessionEpoch'
import pluginAuditLog from './auditLog'
import pluginCreateFile from './createFile'
import pluginLiveUpdates from './liveUpdates'
import pluginNotifications from './notifications'
import LatestRelease from '../../services/version/LatestRelease'
import createUploadHeaders from './uploadHeaders'

// Game installers and map packs are several GiB, and the multipart plugin answers a larger file with the "file too
// large" error. The reverse proxy of the compose setup sets no body limit of its own.
export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024 * 1024
export const MAX_UPLOAD_FILES = 2
export const MAX_UPLOAD_PARTS = 10

// Register plugins
const pluginRegister: FastifyPluginAsync = async (fastify) => {
  await fastify.register(pluginEnv)
  await fastify.register(pluginSensible, {
    sharedSchemaId: 'HttpError',
  })
  await fastify.register(pluginCustomErrors)
  // refuses every write while a restore replaces the database, so it needs the custom errors
  await fastify.register(pluginRestoreGuard)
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
  // only the routes with a `config.rateLimit` of their own are limited, e.g. the login
  await fastify.register(pluginRateLimit, {
    global: false,
    errorResponseBuilder: (request) =>
      fastify.customErrors.tooManyRequests({
        origin: request.routeOptions.config.name,
      }),
  })
  await fastify.register(pluginJwt, {
    cookie: {
      cookieName: fastify.config.APP_STATIC.jwt.cookieName,
      signed: false,
    },
    // as this is a simple app for lan parties, we don't need to be super secure with key files
    secret: fastify.config.APP_JWT_SECRET,
  })
  await fastify.register(pluginAuthentication)
  await fastify.register(pluginAuditLog)
  await fastify.register(pluginWebsocket, {
    // the clients of the live updates only ever send a ping
    options: { maxPayload: 1024 },
  })
  await fastify.register(pluginLiveUpdates)
  fastify.decorate('latestRelease', new LatestRelease({ log: fastify.log }))
  await fastify.register(pluginRoutes)
  await fastify.register(pluginSwagger, {
    openapi: {
      openapi: '3.1.0',
      info: {
        title: 'LanLoft API',
        description: 'LanLoft API Documentation',
        version: '1.0.0',
      },
    },
  })
  // lists every route and permission, so only for development
  if (fastify.config.APP_ENV === 'local') {
    await fastify.register(pluginSwaggerUi)
  }
  // before the multipart plugin, whose onFile it is
  await fastify.register(pluginCreateFile)
  await fastify.register(pluginMultipart, {
    attachFieldsToBody: true,
    sharedSchemaId: '#multipartSharedSchema',
    // streams every file to disk, instead of the default that holds it in memory
    onFile(part) {
      return fastify.receiveUpload(this, part)
    },
    // the largest form, a download, sends two files (the file and its image) and seven parts
    limits: {
      fileSize: MAX_UPLOAD_BYTES,
      files: MAX_UPLOAD_FILES,
      parts: MAX_UPLOAD_PARTS,
    },
  })
  const { assetsPath, uploadPaths } = fastify.config.APP_STATIC
  await fastify.register(pluginStatic, {
    // the assets first, so an upload can't take the place of one, e.g. of the image placeholder
    root: [assetsPath, uploadPaths.uploadPath],
    prefix: '/public/',
    // hides the incoming folder of the uploads
    dotfiles: 'ignore',
    setHeaders: createUploadHeaders(uploadPaths),
  })

  await fastify.register(pluginDrizzle)
  // reads the epoch the session tokens are checked against, so it needs the database
  await fastify.register(pluginSessionEpoch)
  // builds its repositories on registering, so it needs the database
  await fastify.register(pluginNotifications)
}

export default fastifyPlugin(pluginRegister)
