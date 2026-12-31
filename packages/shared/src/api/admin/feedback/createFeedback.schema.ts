import { Type, type Static } from '@fastify/type-provider-typebox'

export const createFeedbackBodySchema = Type.Object({
  feedback: Type.String(),
  username: Type.String(),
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
