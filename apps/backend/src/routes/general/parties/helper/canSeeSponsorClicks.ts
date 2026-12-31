import type { FastifyInstance, FastifyRequest } from 'fastify'
import holdsPermission from '../../../../fastify/plugins/authenticate/holdsPermission'

// The clicks on the sponsors are what the sponsors admin page shows, so they take its permission.
export const SPONSOR_CLICKS_PERMISSION = 'sponsorsAdminList'

// The recap routes are public: a guest gets the recap without the clicks.
const canSeeSponsorClicks = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
): Promise<boolean> =>
  holdsPermission(fastify, request, SPONSOR_CLICKS_PERMISSION)

export default canSeeSponsorClicks
