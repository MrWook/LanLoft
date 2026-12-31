import type { FastifyRequest } from 'fastify/types/request'
import type { FastifyReply } from 'fastify'
import { ErrorCodes, findCustomErrorByCode } from './customErrors'

export default async function notFoundHandler(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  const notFoundError = findCustomErrorByCode(ErrorCodes.notFound)

  return reply.code(notFoundError!.httpCode).send(notFoundError)
}
