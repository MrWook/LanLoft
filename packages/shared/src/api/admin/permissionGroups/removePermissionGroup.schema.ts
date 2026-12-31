import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'

export const removePermissionGroupParamsSchema = Type.Object({
  id: Type.Number(),
})

export const removePermissionGroupPayloadSchema = emptyResponseTypebox

export type RemovePermissionGroupParamsSchema = Static<
  typeof removePermissionGroupParamsSchema
>
export type RemovePermissionGroupPayloadSchema =
  typeof removePermissionGroupPayloadSchema
