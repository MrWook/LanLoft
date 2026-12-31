import type { MySql2Database } from 'drizzle-orm/mysql2'
import type {
  SearchHit,
  SearchKind,
} from '@repo/shared/src/api/search/search.schema'

// At most five hits per source, so the dropdown stays short
export const SEARCH_HITS_PER_SOURCE = 5
export const SEARCH_EXCERPT_LENGTH = 80

export interface SearchQuery {
  // the trimmed text typed
  text: string
  // `text` as a LIKE pattern
  pattern: string
  language: string
  limit: number
}

export interface SearchSource {
  kind: SearchKind
  // the list permission of the source's page, null for a public one
  permission: string | null
  // the `titleKey` of the page's menu entry, which has to be active
  menuKey: string
  find: (db: MySql2Database, query: SearchQuery) => Promise<SearchHit[]>
}
