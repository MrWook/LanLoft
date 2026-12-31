import { type Static, Type } from '@fastify/type-provider-typebox'

// The order of the groups in the answer
export const SEARCH_KINDS = [
  'attendee',
  'seat',
  'game',
  'tournament',
  'faq',
  'rule',
  'download',
  'timetable',
  'boardPost',
] as const

export type SearchKind = (typeof SEARCH_KINDS)[number]

// Unsafe, as a union built from a mapped array loses its literal types
const searchKindTypebox = Type.Unsafe<SearchKind>(
  Type.String({ enum: [...SEARCH_KINDS] }),
)

// Shorter texts find too much to be of use
export const SEARCH_TEXT_MIN_LENGTH = 2

export const searchQuerystringSchema = Type.Object({
  q: Type.String({ minLength: SEARCH_TEXT_MIN_LENGTH, maxLength: 100 }),
  language: Type.String({ maxLength: 4 }),
})

export const searchHitSchema = Type.Object({
  kind: searchKindTypebox,
  id: Type.String(),
  title: Type.String(),
  excerpt: Type.Union([Type.String(), Type.Null()]),
  path: Type.String(),
})

// only the kinds that have hits
export const searchPayloadSchema = Type.Object({
  groups: Type.Array(
    Type.Object({
      kind: searchKindTypebox,
      hits: Type.Array(searchHitSchema),
    }),
  ),
})

export type SearchQuerystringSchema = Static<typeof searchQuerystringSchema>
export type SearchHit = Static<typeof searchHitSchema>
export type SearchPayload = Static<typeof searchPayloadSchema>
