import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import type { FastifyRequest } from 'fastify'
import { listPollsPayloadSchema } from '@repo/shared/src/api/general/poll/listPolls.schema'
import PollRepository from '../../../db/repository/Poll'
import { JwtContent } from '../../../types'
import toPollEntry from './helper/toPollEntry'

// The list is public, a logged in user also gets their own votes and the results of the polls they voted on
const getUserId = async (request: FastifyRequest) => {
  try {
    const userData = await request.jwtVerify<JwtContent>()
    return userData.userId
  } catch {
    return null
  }
}

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description: 'List the polls with the results the user may see',
    tags: ['poll'],
    response: {
      200: listPollsPayloadSchema,
      404: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'pollList' } },
    async (request) => {
      const pollRepository = new PollRepository(fastify.db)

      const userId = await getUserId(request)
      const polls = await pollRepository.findAllWithResults(userId)

      const now = new Date()
      return {
        serverTime: now.toISOString(),
        polls: polls.map((poll) => toPollEntry(poll, now)),
      }
    },
  )
}

export default routes
