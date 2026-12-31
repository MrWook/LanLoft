import type { FastifyInstance, FastifyRequest } from 'fastify'
import holdsPermission from '../../../../fastify/plugins/authenticate/holdsPermission'

// The ratings are what the admin feedback page shows, so they take its permission.
export const RATINGS_PERMISSION = 'feedbackList'

// The recap routes are public: a guest gets the recap without the ratings.
const canSeeRatings = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
): Promise<boolean> => holdsPermission(fastify, request, RATINGS_PERMISSION)

export default canSeeRatings
