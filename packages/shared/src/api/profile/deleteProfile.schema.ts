import { Type, type Static } from '@fastify/type-provider-typebox'
import { emptyResponseTypebox } from '../emptyResponse.schema'
import { PASSWORD_MAX_LENGTH } from '../admin/users/createUser.schema'

export const deleteProfileBodySchema = Type.Object(
  {
    // only checked against the stored hash, so no length rules of its own
    password: Type.String({ minLength: 1, maxLength: PASSWORD_MAX_LENGTH }),
  },
  { additionalProperties: false },
)

export const deleteProfilePayloadSchema = emptyResponseTypebox

export type DeleteProfileBodySchema = Static<typeof deleteProfileBodySchema>
export type DeleteProfilePayloadSchema = typeof deleteProfilePayloadSchema
