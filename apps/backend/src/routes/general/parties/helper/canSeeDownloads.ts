import type { FastifyInstance, FastifyRequest } from 'fastify'
import holdsPermission from '../../../../fastify/plugins/authenticate/holdsPermission'

// The download counts are what the downloads page shows to its editors, so they take that permission.
export const DOWNLOADS_PERMISSION = 'downloadsEdit'

// The recap routes are public: a guest gets the recap without the downloads.
const canSeeDownloads = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
): Promise<boolean> => holdsPermission(fastify, request, DOWNLOADS_PERMISSION)

export default canSeeDownloads
