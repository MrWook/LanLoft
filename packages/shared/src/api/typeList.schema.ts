import { type Static, Type } from '@fastify/type-provider-typebox'

export { UserStatus } from './userTypes'

export const typeListPayloadSchema = Type.Object({
  permissionGroups: Type.Array(
    Type.Object({
      id: Type.Number(),
      name: Type.String(),
    }),
  ),
})

export type TypeListPayloadSchema = Static<typeof typeListPayloadSchema>
