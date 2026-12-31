import { Type, type Static } from '@fastify/type-provider-typebox'

export const FEEDBACK_MAX_LENGTH = 5000
// the length of the column
export const FEEDBACK_USERNAME_MAX_LENGTH = 191

export const createFeedbackBodySchema = Type.Object({
  feedback: Type.String({ minLength: 1, maxLength: FEEDBACK_MAX_LENGTH }),
  // the nickname is optional
  username: Type.String({ maxLength: FEEDBACK_USERNAME_MAX_LENGTH }),
})

export const createFeedbackPayloadSchema = Type.Object({
  id: Type.Number(),
  ip: Type.String(),
  username: Type.String(),
  feedback: Type.String(),
  createdAt: Type.String(),
})

export type CreateFeedbackBodySchema = Static<typeof createFeedbackBodySchema>
export type CreateFeedbackPayloadSchema = Static<
  typeof createFeedbackPayloadSchema
>
