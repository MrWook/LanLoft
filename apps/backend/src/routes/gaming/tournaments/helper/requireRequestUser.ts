import type { FastifyInstance, FastifyRequest } from 'fastify'

// The user of a route that needs a permission: request.user is set by the jwtVerify of the authentication hook
const requireRequestUser = (
  fastify: FastifyInstance,
  request: Pick<FastifyRequest, 'user'>,
  origin: string,
): NonNullable<FastifyRequest['user']> => {
  if (!request.user) {
    throw fastify.customErrors.authenticationNeeded({ origin })
  }

  return request.user
}

export default requireRequestUser
