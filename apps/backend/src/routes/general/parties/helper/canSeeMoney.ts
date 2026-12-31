import type { FastifyInstance, FastifyRequest } from 'fastify'
import holdsPermission from '../../../../fastify/plugins/authenticate/holdsPermission'

// The money of a recap is what the orders report shows, so it takes the report's permission.
export const MONEY_PERMISSION = 'ordersAdminReport'

// The recap routes are public: a guest gets the recap without the money.
const canSeeMoney = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
): Promise<boolean> => holdsPermission(fastify, request, MONEY_PERMISSION)

export default canSeeMoney
