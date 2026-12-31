import { randomUUID } from 'node:crypto'
import toLikePattern from '../../src/services/search/likePattern'
import {
  SEARCH_HITS_PER_SOURCE,
  type SearchQuery,
} from '../../src/services/search/types'

// A word no other spec's rows hold, as the specs share one database.
export const uniqueWord = () => randomUUID().slice(0, 8)

export const toQuery = (
  text: string,
  overwrite?: Partial<SearchQuery>,
): SearchQuery => ({
  text,
  pattern: toLikePattern(text),
  language: 'de',
  limit: SEARCH_HITS_PER_SOURCE,
  ...overwrite,
})
