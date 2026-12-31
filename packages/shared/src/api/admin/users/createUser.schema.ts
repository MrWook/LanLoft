import { Type, type Static } from '@fastify/type-provider-typebox'
import { UserStatus } from '../../userTypes'

// this is only a lan party page so we don't need strict password rules
export const PASSWORD_MIN_LENGTH = 2

// bcrypt reads no more than 72 bytes of a password
export const PASSWORD_MAX_LENGTH = 72
// The length of the varchar(191) column users.username
export const USERNAME_MAX_LENGTH = 191

export const passwordTypebox = Type.String({
  minLength: PASSWORD_MIN_LENGTH,
  maxLength: PASSWORD_MAX_LENGTH,
})

// The backend stores the name trimmed, so a blank one would be empty, and the routes check the trimmed name against the
// others, as the collation ignores only trailing spaces and " Max" would pass as another user next to "Max". Control
// and format characters (a zero-width space, a direction mark) and line breaks are refused: they don't show, so
// "Max" with one of them would look like Max to everyone else. A compatibility form (a full-width "Ｍａｘ") needs no
// NFKC here, as the collation already takes it for the same name. The frontend's form rule tests the same pattern, with
// the flag `u` that AJV adds itself.
export const USERNAME_PATTERN = '^(?=.*\\S)[^\\p{Cc}\\p{Cf}\\p{Zl}\\p{Zp}]*$'

export const usernameTypebox = Type.String({
  minLength: 1,
  maxLength: USERNAME_MAX_LENGTH,
  pattern: USERNAME_PATTERN,
})

// closed, so that no other column of the user (a nickname, paidAt) comes through; only a super user may send isSuper
export const createUserBodySchema = Type.Object(
  {
    username: usernameTypebox,
    password: passwordTypebox,
    status: Type.Enum(UserStatus),
    permissionGroupId: Type.Number(),
    mustChangePassword: Type.Boolean(),
    isSuper: Type.Optional(Type.Boolean()),
  },
  { additionalProperties: false },
)

// without the password hash
export const createUserPayloadSchema = Type.Object({
  id: Type.Number(),
  username: Type.String(),
  status: Type.Enum(UserStatus),
  isSuper: Type.Boolean(),
  permissionGroupId: Type.Number(),
  mustChangePassword: Type.Boolean(),
})

export type CreateUserBodySchema = Static<typeof createUserBodySchema>
export type CreateUserPayloadSchema = Static<typeof createUserPayloadSchema>
