import { Static, Type } from '@fastify/type-provider-typebox'
import { selectPermissionGroupsSchema } from '../db/schema/permissionGroups'

export const typeListPayloadSchema = Type.Object({
  permissionGroups: selectPermissionGroupsSchema,
})

export type TypeListPayloadSchema = Static<typeof typeListPayloadSchema>
