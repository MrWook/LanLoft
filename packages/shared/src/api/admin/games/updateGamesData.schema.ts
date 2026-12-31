import { type Static, Type } from '@fastify/type-provider-typebox'

export const updateGamesDataResponseSchema = Type.Object({
  imported: Type.Number(),
  skipped: Type.Number(),
  errors: Type.Array(Type.String()),
  summary: Type.Object({
    gamedigEntries: Type.Number(),
    etiEntries: Type.Number(),
    mergedEntries: Type.Number(),
  }),
})

export type UpdateGamesDataResponseSchema = Static<
  typeof updateGamesDataResponseSchema
>
