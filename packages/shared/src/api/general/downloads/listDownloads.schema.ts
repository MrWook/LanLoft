import { Type, type Static } from '@fastify/type-provider-typebox'

export const listDownloadsPayloadSchema = Type.Array(
  Type.Object({
    id: Type.Number(),
    name: Type.String(),
    filePath: Type.String(),
    imagePath: Type.String(),
    fileName: Type.String(),
    imageName: Type.String(),
  }),
)

export type ListDownloadsPayloadSchema = Static<
  typeof listDownloadsPayloadSchema
>
