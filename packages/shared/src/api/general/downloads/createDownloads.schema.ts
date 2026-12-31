import { Type, type Static } from '@fastify/type-provider-typebox'

export const createDownloadsBodySchema = Type.Object({
  file: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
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
  filename: Type.String(),
  imageName: Type.String(),
})

export type CreateDownloadsBodySchema = Static<typeof createDownloadsBodySchema>
export type CreateDownloadsPayloadSchema = Static<
  typeof createDownloadsPayloadSchema
>
