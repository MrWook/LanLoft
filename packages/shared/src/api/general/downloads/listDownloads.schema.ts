import { Type, type Static } from '@fastify/type-provider-typebox'

export const listDownloadsEntry = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filePath: Type.Union([Type.String(), Type.Null()]),
  imagePath: Type.String(),
  filename: Type.Union([Type.String(), Type.Null()]),
  imageName: Type.String(),
  description: Type.Union([Type.String(), Type.Null()]),
  url: Type.Union([Type.String(), Type.Null()]),
  // the stored bytes: computed for an upload, typed for a link
  size: Type.Union([Type.Number(), Type.Null()]),
  checksum: Type.Union([Type.String(), Type.Null()]),
  // in bytes, null when the file is missing on the disk
  fileSize: Type.Union([Type.Number(), Type.Null()]),
  // how often it was fetched: null for whoever may not edit downloads
  fetchCount: Type.Union([Type.Number(), Type.Null()]),
})

export const listDownloadsPayloadSchema = Type.Array(listDownloadsEntry)

export type ListDownloadsEntry = Static<typeof listDownloadsEntry>
export type ListDownloadsPayloadSchema = Static<
  typeof listDownloadsPayloadSchema
>
