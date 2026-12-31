import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  CHAT_SEARCH_MIN_LENGTH,
  chatSearchPayloadTypebox,
  chatSearchQuery,
} from '@repo/shared/src/api/general/chat/chat.schema'
import ChatSearchRepository from '../../../db/repository/chat/ChatSearch'
import requireRequestUser from '../../gaming/tournaments/helper/requireRequestUser'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Search the chat for a term of at least 3 characters: users and chat groups on the first page, and the messages of the conversations the viewer may read, 20 per page, newest first',
    tags: ['chat'],
    querystring: chatSearchQuery,
    response: {
      200: chatSearchPayloadTypebox,
      400: { $ref: 'HttpError' },
    },
  }
  fastify.get(
    '/search',
    {
      schema,
      config: {
        isPermissionNeeded: true,
        name: 'chatList',
        // A search scans the messages, so a script repeating it would load the database
        rateLimit: { max: 10, timeWindow: 10_000 },
      },
    },
    async (request) => {
      const { userId } = requireRequestUser(fastify, request, 'chatList')
      // The schema counts the spaces around the term, which match nothing worth a scan.
      const term = request.query.q.trim()
      if (term.length < CHAT_SEARCH_MIN_LENGTH) {
        throw fastify.customErrors.paramsInvalid({ origin: 'chatList' })
      }
      return await new ChatSearchRepository(fastify.db).search(
        userId,
        term,
        request.query.before,
      )
    },
  )
}

export default routes
