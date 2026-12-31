import { type Static, Type } from '@fastify/type-provider-typebox'

export const mergeGamesBodySchema = Type.Object({
  targetName: Type.String(),
  sourceName: Type.String(),
})

export const mergeGamesResponseSchema = Type.Object({
  success: Type.Boolean(),
  message: Type.String(),
  mergedGame: Type.Optional(
    Type.Object({
      name: Type.String(),
      gamedigId: Type.Union([Type.String(), Type.Null()]),
      etiId: Type.Union([Type.String(), Type.Null()]),
    }),
  ),
})

export type MergeGamesBodySchema = Static<typeof mergeGamesBodySchema>
export type MergeGamesResponseSchema = Static<typeof mergeGamesResponseSchema>
