import { Type, type Static } from '@fastify/type-provider-typebox'

// The languages the app is translated into; the varchar(4) language columns of the rules, the markup pages and the
// game information hold one of them
export const languageTypebox = Type.Union([
  Type.Literal('de'),
  Type.Literal('en'),
])

export type Language = Static<typeof languageTypebox>

export const LANGUAGES: Language[] = ['de', 'en']
