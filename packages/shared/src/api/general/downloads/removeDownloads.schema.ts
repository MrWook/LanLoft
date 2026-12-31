import { Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeDownloadsParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeDownloadsPayloadSchema = emptyResponseTypebox
