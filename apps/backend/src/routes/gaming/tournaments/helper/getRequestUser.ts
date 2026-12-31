import type { FastifyRequest } from 'fastify'
import type { JwtContent } from '../../../../types'

// The user of a route that is public but answers by who asks, null for a visitor and for a token that is invalid
const getRequestUser = async (
  request: FastifyRequest,
): Promise<JwtContent | null> => {
  try {
    return await request.jwtVerify<JwtContent>()
  } catch {
    return null
  }
}

export default getRequestUser
