import { Type } from '@fastify/type-provider-typebox'

export const createFileBodySchema = Type.Object({
  file: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

export const createFilePayloadSchema = Type.Object({}) // No 200 response defined, so export an empty object
