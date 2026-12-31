import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'

export const createFileBodySchema = Type.Object({
  file: Type.Ref('#multipartSharedSchema', {
    isFile: true,
  }),
})

export const createFilePayloadSchema = emptyResponseTypebox

export type CreateFileBodySchema = Static<typeof createFileBodySchema>
