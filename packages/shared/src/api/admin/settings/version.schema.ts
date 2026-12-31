import { Type, type Static } from '@fastify/type-provider-typebox'

export const versionPayloadSchema = Type.Object({
  current: Type.String(),
  latest: Type.Union([Type.String(), Type.Null()]),
  isUpdateAvailable: Type.Boolean(),
  releaseUrl: Type.Union([Type.String(), Type.Null()]),
})

export type VersionPayloadSchema = Static<typeof versionPayloadSchema>
