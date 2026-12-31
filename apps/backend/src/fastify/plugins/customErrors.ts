import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import {
  CustomError,
  CustomErrors,
  ErrorCodes,
  errors,
} from '../errors/customErrors'

const isClientError = (error: unknown) =>
  error instanceof Error &&
  'statusCode' in error &&
  typeof error.statusCode === 'number' &&
  error.statusCode < 500

const customErrorsPlugin: FastifyPluginAsync = async (fastify) => {
  const customErrors = Object.fromEntries(
    Object.values(ErrorCodes).map((code) => {
      const { httpCode, message } = errors[code]
      // `code` is part of the HttpError response schema, so the frontend
      // receives it and can show a translated message for it
      const createError: CustomError = (extraData = {}) => {
        return fastify.httpErrors.createError(httpCode ?? 400, message, {
          code,
          ...extraData,
        })
      }
      return [code, createError]
    }),
  ) as CustomErrors

  fastify.decorate('customErrors', customErrors)

  // Client errors (validation, custom errors, auth) keep their message, anything
  // else is logged and answered with a generic error so no internals leak
  fastify.setErrorHandler((error, request, reply) => {
    if (isClientError(error)) {
      return reply.send(error)
    }
    request.log.error({ err: error }, 'Unhandled error')
    return reply.send(
      customErrors.serverError({ origin: request.routeOptions.config.name }),
    )
  })

  fastify.setNotFoundHandler(async (request) => {
    throw customErrors.notFound({ origin: `${request.method} ${request.url}` })
  })
}

export default fastifyPlugin(customErrorsPlugin)
