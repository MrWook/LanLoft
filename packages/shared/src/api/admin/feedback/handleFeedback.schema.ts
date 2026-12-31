import { type Static, Type } from '@fastify/type-provider-typebox'

export const handleFeedbackParamsSchema = Type.Object({
  id: Type.Number(),
})

export const handleFeedbackBodySchema = Type.Object(
  {
    isHandled: Type.Boolean(),
  },
  { additionalProperties: false },
)

export const handleFeedbackPayloadSchema = Type.Object({
  id: Type.Number(),
  handledAt: Type.Union([Type.String(), Type.Null()]),
})

export type HandleFeedbackBodySchema = Static<typeof handleFeedbackBodySchema>
export type HandleFeedbackPayloadSchema = Static<
  typeof handleFeedbackPayloadSchema
>
