import type { FastifyPluginAsync } from 'fastify'
import fastifyPlugin from 'fastify-plugin'
import {
  CustomErrorExtraData,
  CustomErrors,
  errors,
} from '../errors/customErrors'

const customErrorsPlugin: FastifyPluginAsync = async (fastify) => {
  const customErrors = errors.reduce<Partial<CustomErrors>>(
    (newObject, { httpCode, code, message }) => {
      // eslint-disable-next-line no-param-reassign
      newObject[code] = (extraData: CustomErrorExtraData = {}) => {
        return fastify.httpErrors.createError(httpCode ?? 400, message, {
          type: code,
          ...extraData,
        })
      }
      return newObject
    },
    {},
  )

  fastify.decorate('customErrors', customErrors as CustomErrors)
}

export default fastifyPlugin(customErrorsPlugin)
