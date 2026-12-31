import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import { listPollsPayloadSchema } from '@repo/shared/src/api/general/poll/listPolls.schema'
import PollRepository from '../../../db/repository/Poll'
import findRequestUser from '../../../fastify/plugins/authenticate/findRequestUser'
import toPollEntry from './helper/toPollEntry'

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

      // The list is public, a logged in user also gets their own votes and the results of the polls they voted on
      const user = await findRequestUser(fastify.db, request)
      const polls = await pollRepository.findAllWithResults(
        user?.userId ?? null,
      )

      const now = new Date()
      return {
        serverTime: now.toISOString(),
        polls: polls.map((poll) => toPollEntry(poll, now)),
      }
    },
  )
}

export default routes
