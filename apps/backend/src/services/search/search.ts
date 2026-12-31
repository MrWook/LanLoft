import type { FastifyInstance, FastifyRequest } from 'fastify'
import type {
  SearchPayload,
  SearchQuerystringSchema,
} from '@repo/shared/src/api/search/search.schema'
import MenuRepository from '../../db/repository/Menu'
import holdsPermission from '../../fastify/plugins/authenticate/holdsPermission'
import toLikePattern from './likePattern'
import SEARCH_SOURCES from './sources'
import { SEARCH_HITS_PER_SOURCE, type SearchQuery } from './types'

export const SEARCH_TEXT_MIN_LENGTH = 2

// The hits of every source the request may open: its menu entry is active and, for the pages whose routes need a
// permission (attendees, board), the user holds it; the other pages are open to every visitor, a guest included.
const search = async (
  fastify: FastifyInstance,
  request: FastifyRequest,
  { q, language }: SearchQuerystringSchema,
): Promise<SearchPayload> => {
  const text = q.trim()
  if (text.length < SEARCH_TEXT_MIN_LENGTH) {
    return { groups: [] }
  }

  const query: SearchQuery = {
    text,
    pattern: toLikePattern(text),
    language,
    limit: SEARCH_HITS_PER_SOURCE,
  }
  const activeMenuKeys = new Set(
    (await new MenuRepository(fastify.db).findActiveEntries()).map(
      (entry) => entry.titleKey,
    ),
  )

  const groups: SearchPayload['groups'] = []
  // one after the other, so a search takes one connection of the pool instead of nine
  for (const source of SEARCH_SOURCES) {
    if (!activeMenuKeys.has(source.menuKey)) {
      continue
    }
    const isAllowed =
      source.permission === null ||
      (await holdsPermission(fastify, request, source.permission))
    if (!isAllowed) {
      continue
    }
    const hits = await source.find(fastify.db, query)
    if (hits.length > 0) {
      groups.push({ kind: source.kind, hits })
    }
  }
  return { groups }
}

export default search
