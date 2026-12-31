import { Type, type Static } from '@fastify/type-provider-typebox'
import { createDownloadsBodySchema } from './createDownloads.schema'

export const editDownloadsParamsSchema = Type.Object({
  id: Type.Number(),
})

// The fields of the create form, but every file is optional: a download without a new file keeps its file unless the
// url makes it a link, and one without a new image keeps its image. Name and description replace the stored ones, a
// missing description clears it, and so does a missing size or checksum of a link.
export const editDownloadsBodySchema = Type.Object({
  // a loose file of the agent is published with the create only
  ...Type.Omit(createDownloadsBodySchema, ['agentFileName', 'agentFileSize'])
    .properties,
  image: Type.Optional(
    Type.Ref('#multipartSharedSchema', {
      isFile: true,
    }),
  ),
})

export const editDownloadsPayloadSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
})

export type EditDownloadsParamsSchema = Static<typeof editDownloadsParamsSchema>
export type EditDownloadsBodySchema = Static<typeof editDownloadsBodySchema>
export type EditDownloadsPayloadSchema = Static<
  typeof editDownloadsPayloadSchema
>
