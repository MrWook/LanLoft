import { Type } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removeGameServerParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removeGameServerPayloadSchema = emptyResponseTypebox
