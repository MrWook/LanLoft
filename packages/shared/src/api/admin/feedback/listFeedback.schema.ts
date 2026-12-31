import { type Static, Type } from '@fastify/type-provider-typebox'
import { createFeedbackPayloadSchema } from './createFeedback.schema'

export const listFeedbackPayloadSchema = Type.Array(
  Type.Object({
    ...createFeedbackPayloadSchema.properties,
    // when staff marked it as dealt with, null while it is open
    handledAt: Type.Union([Type.String(), Type.Null()]),
  }),
)

export type ListFeedbackPayloadSchema = Static<typeof listFeedbackPayloadSchema>
