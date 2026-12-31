import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../../emptyResponse.schema'
import { UserStatus } from '../../typeList.schema'
import { USERNAME_MAX_LENGTH, passwordTypebox } from './createUser.schema'

export const editUserParamsSchema = Type.Object({
  id: Type.Number(),
})

// closed, so that no other column of the user (a nickname, paidAt) comes through; only a super user may change
// isSuper, and left out it stays as it is
export const editUserBodySchema = Type.Object(
  {
    username: Type.String({ minLength: 1, maxLength: USERNAME_MAX_LENGTH }),
    // empty keeps the password
    password: Type.Union([Type.Literal(''), passwordTypebox]),
    status: Type.Enum(UserStatus),
    permissionGroupId: Type.Number(),
    mustChangePassword: Type.Boolean(),
    isSuper: Type.Optional(Type.Boolean()),
    // what the form was loaded with: the server refuses the edit once another one changed it meanwhile, so a save never
    // undoes a block, an approval or a regrouping it never saw
    loaded: Type.Object(
      {
        status: Type.Enum(UserStatus),
        permissionGroupId: Type.Number(),
        mustChangePassword: Type.Boolean(),
        isSuper: Type.Boolean(),
      },
      { additionalProperties: false },
    ),
  },
  { additionalProperties: false },
)

export const editUserPayloadSchema = emptyResponseTypebox

export type EditUserParamsSchema = Static<typeof editUserParamsSchema>
export type EditUserBodySchema = Static<typeof editUserBodySchema>
export type EditUserPayloadSchema = typeof editUserPayloadSchema
