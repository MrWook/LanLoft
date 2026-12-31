import { Type, type Static } from '@fastify/type-provider-typebox'
import { DOWNLOAD_URL_MAX_LENGTH } from './downloadUrl'

export const createDownloadsBodySchema = Type.Object({
  // a download is either this file or the url below, the route checks that exactly one is given
  file: Type.Optional(
    Type.Ref('#multipartSharedSchema', {
      isFile: true,
    }),
  ),
  url: Type.Optional(
    Type.Object({
      value: Type.String({ maxLength: DOWNLOAD_URL_MAX_LENGTH }),
    }),
  ),
  // only for a link: the typed size in bytes and SHA-256 checksum, a file gets both computed and the route refuses them
  // with a file
  size: Type.Optional(Type.Object({ value: Type.String() })),
  checksum: Type.Optional(Type.Object({ value: Type.String() })),
  image: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
  name: Type.Object({
    value: Type.String(),
  }),
  description: Type.Optional(
    Type.Object({
      value: Type.String(),
    }),
  ),
})

export const createDownloadsPayloadSchema = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  filename: Type.Union([Type.String(), Type.Null()]),
  imageName: Type.String(),
})

export type CreateDownloadsBodySchema = Static<typeof createDownloadsBodySchema>
export type CreateDownloadsPayloadSchema = Static<
  typeof createDownloadsPayloadSchema
>
