import type { HttpError } from '@fastify/sensible'
import type { LooseObject } from '../../types'

export enum ErrorCodes {
  authenticationNeeded = 'authenticationNeeded',
  accessDenied = 'accessDenied',
  notFound = 'notFound',
  serverError = 'serverError',
  paramsInvalid = 'paramsInvalid',
  userBlocked = 'userBlocked',
  userDisabled = 'userDisabled',
  pollAlreadyVoted = 'pollAlreadyVoted',
  pollExpired = 'pollExpired',
  pollMultiSelectLocked = 'pollMultiSelectLocked',
  gameDoesNotExists = 'gameDoesNotExists',
  loginInvalid = 'loginInvalid',
  passwordChangeInvalid = 'passwordChangeInvalid',
  passwordToWeak = 'passwordToWeak',
  superUserDelete = 'superUserDelete',
  superUserChange = 'superUserChange',
  routeConfigNotFound = 'routeConfigNotFound',
  userNotFound = 'userNotFound',
  fileAlreadyExists = 'fileAlreadyExists',
  gamesNotMergeable = 'gamesNotMergeable',
  markupAlreadyExists = 'markupAlreadyExists',
  gameInformationAlreadyExists = 'gameInformationAlreadyExists',
}

interface ErrorDefinition {
  message: string
  httpCode?: number
}

// Typed by ErrorCodes, so a new code without a definition does not compile
export const errors: Record<ErrorCodes, ErrorDefinition> = {
  [ErrorCodes.authenticationNeeded]: {
    message: 'To access this route you need to be authenticated',
    httpCode: 401,
  },
  [ErrorCodes.accessDenied]: {
    message: 'Your are not allowed to use this route',
    httpCode: 403,
  },
  [ErrorCodes.notFound]: {
    message: 'Page not found',
    httpCode: 404,
  },
  [ErrorCodes.serverError]: {
    message: 'The server encountered an error',
    httpCode: 500,
  },
  [ErrorCodes.paramsInvalid]: {
    message: 'Your parameters are invalid',
  },
  [ErrorCodes.userBlocked]: {
    message: 'The user is blocked',
  },
  [ErrorCodes.userDisabled]: {
    message: 'The user is disabled',
  },
  [ErrorCodes.pollAlreadyVoted]: {
    message: 'The user has already voted',
  },
  [ErrorCodes.pollExpired]: {
    message: 'The poll is closed',
  },
  [ErrorCodes.pollMultiSelectLocked]: {
    message:
      'The poll has votes already, it can no longer switch between single and multiple choice',
  },
  [ErrorCodes.gameDoesNotExists]: {
    message: 'The game does not exists',
  },
  [ErrorCodes.loginInvalid]: {
    message: 'Username or password wrong',
  },
  [ErrorCodes.passwordChangeInvalid]: {
    message: 'Wrong password',
  },
  [ErrorCodes.passwordToWeak]: {
    message: 'Password is to weak',
  },
  [ErrorCodes.superUserDelete]: {
    message: 'Cannot delete superuser',
  },
  [ErrorCodes.superUserChange]: {
    message: 'Cannot change specific superuser data',
  },
  [ErrorCodes.routeConfigNotFound]: {
    message: 'The route config was not found.',
  },
  [ErrorCodes.userNotFound]: {
    message: 'The user could not be found',
  },
  [ErrorCodes.fileAlreadyExists]: {
    message: 'The file already exists',
  },
  [ErrorCodes.gamesNotMergeable]: {
    message:
      'Games can only be merged if one has only a gamedig id and the other has only an eti id',
  },
  [ErrorCodes.markupAlreadyExists]: {
    message: 'Markup content with this name and language already exists',
  },
  [ErrorCodes.gameInformationAlreadyExists]: {
    message: 'Game information with this name and language already exists',
  },
}

export interface CustomErrorExtraData extends LooseObject {
  data?: LooseObject
  origin?: string
}

export type CustomError = (extraData?: CustomErrorExtraData) => HttpError

export type CustomErrors = Record<ErrorCodes, CustomError>
