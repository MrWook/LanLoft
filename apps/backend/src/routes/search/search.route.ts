import { FastifyPluginAsyncTypebox } from '@fastify/type-provider-typebox'
import {
  searchPayloadSchema,
  searchQuerystringSchema,
} from '@repo/shared/src/api/search/search.schema'
import search from '../../services/search/search'

const routes: FastifyPluginAsyncTypebox = async (fastify) => {
  const schema = {
    description:
      'Search the pages the requester may open: attendees, seats, games, tournaments, the FAQ, rules, downloads, the timetable and the board',
    tags: ['search'],
    querystring: searchQuerystringSchema,
    response: {
      200: searchPayloadSchema,
    },
  }
  // Public, as the seating plan and the FAQ are; every source checks its own page's permission.
  fastify.get(
    '',
    { schema, config: { isPermissionNeeded: false, name: 'search' } },
    async (request) => await search(fastify, request, request.query),
  )
}

export default routes
