import { Type, type Static } from '@fastify/type-provider-typebox'

export const listDownloadsEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filePath: Type.String(),
  imagePath: Type.String(),
  filename: Type.String(),
  imageName: Type.String(),
})

export const listDownloadsPayloadSchema = Type.Array(listDownloadsEntry)

export type ListDownloadsEntry = Static<typeof listDownloadsEntry>
export type ListDownloadsPayloadSchema = Static<
  typeof listDownloadsPayloadSchema
>
