import type { FastifyPluginAsync } from 'fastify'
import type { HttpError } from '@fastify/sensible'
import fastifyPlugin from 'fastify-plugin'
import type { LooseObject } from '../types'

export enum ErrorCodes {
  authenticationNeeded = 'authenticationNeeded',
  accessDenied = 'accessDenied',
  notFound = 'notFound',
  serverError = 'serverError',
  paramsInvalid = 'paramsInvalid',
  userBlocked = 'userBlocked',
  userDisabled = 'userDisabled',
  pollAlreadyVoted = 'pollAlreadyVoted',
  gameDoesNotExists = 'gameDoesNotExists',
  loginInvalid = 'loginInvalid',
  passwordChangeInvalid = 'passwordChangeInvalid',
  passwordToWeak = 'passwordToWeak',
  superUserDelete = 'superUserDelete',
  superUserChange = 'superUserChange',
  routeConfigNotFound = 'routeConfigNotFound',
  userNotFound = 'userNotFound',
  fileAlreadyExists = 'fileAlreadyExists',
}

const errors = [
  {
    code: ErrorCodes.authenticationNeeded,
    message: 'To access this route you need to be authenticated',
    httpCode: 401,
  },
  {
    code: ErrorCodes.accessDenied,
    message: 'Your are not allowed to use this route',
    httpCode: 403,
  },
  {
    code: ErrorCodes.notFound,
    message: 'Page not found',
    httpCode: 404,
  },
  {
    code: ErrorCodes.serverError,
    message: 'The server encountered an error',
    httpCode: 500,
  },
  {
    code: ErrorCodes.paramsInvalid,
    message: 'Your parameters are invalid',
  },
  {
    code: ErrorCodes.userBlocked,
    message: 'The user is blocked',
  },
  {
    code: ErrorCodes.userDisabled,
    message: 'The user is disabled',
  },
  {
    code: ErrorCodes.pollAlreadyVoted,
    message: 'The has user already voted',
  },
  {
    code: ErrorCodes.gameDoesNotExists,
    message: 'The game does not exists',
  },
  {
    code: ErrorCodes.loginInvalid,
    message: 'Username or password wrong',
  },
  {
    code: ErrorCodes.passwordChangeInvalid,
    message: 'Wrong password',
  },
  {
    code: ErrorCodes.passwordToWeak,
    message: 'Password is to weak',
  },
  {
    code: ErrorCodes.superUserDelete,
    message: 'Cannot delete superuser',
  },
  {
    code: ErrorCodes.superUserChange,
    message: 'Cannot change specific superuser data',
  },
  {
    code: ErrorCodes.routeConfigNotFound,
    message: 'The route config was not found.',
  },
  {
    code: ErrorCodes.userNotFound,
    message: 'The user could not be found',
  },
  {
    code: ErrorCodes.fileAlreadyExists,
    message: 'The file already exists',
  },
]

export interface CustomErrorExtraData extends LooseObject {
  data?: LooseObject
  origin?: string
}

export type CustomError = (extraData?: CustomErrorExtraData) => HttpError

export type CustomErrors = Record<ErrorCodes, CustomError>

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
