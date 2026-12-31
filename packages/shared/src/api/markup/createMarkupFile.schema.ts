import { Type, type Static } from '@fastify/type-provider-typebox'

export const createMarkupFileBodySchema = Type.Object({
  file: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

export const createMarkupFilePayloadSchema = Type.Object({
  filename: Type.String(),
})

export type CreateMarkupFilePayloadSchema = Static<
  typeof createMarkupFilePayloadSchema
>
