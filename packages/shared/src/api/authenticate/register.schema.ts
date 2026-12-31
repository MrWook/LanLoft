import { type Static, Type } from '@fastify/type-provider-typebox'
import { UserStatus } from '../typeList.schema'
import { createUserBodySchema } from '../admin/users/createUser.schema'
import { loginPayloadSchema } from './login.schema'

// The settings that open the sign-up, stored as 'true' or 'false' like every setting as a string
export const SELF_REGISTRATION_SETTING = 'selfRegistration'
// while on, a new account waits as registered until an admin activates it
export const SELF_REGISTRATION_APPROVAL_SETTING = 'selfRegistrationApproval'

export const registerBodySchema = Type.Pick(createUserBodySchema, [
  'username',
  'password',
])

// An account that needs no approval is logged in right away and gets what the login answers
export const registerPayloadSchema = Type.Object({
  status: Type.Enum(UserStatus),
  session: Type.Optional(loginPayloadSchema),
})

export type RegisterBodySchema = Static<typeof registerBodySchema>
export type RegisterPayloadSchema = Static<typeof registerPayloadSchema>
