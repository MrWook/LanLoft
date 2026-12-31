import { type Static, Type } from '@fastify/type-provider-typebox'
import { createFeedbackPayloadSchema } from './createFeedback.schema'

export const feedbackSummaryTypebox = Type.Object({
  // the average of one decimal place, null while nobody rated the scale
  food: Type.Object({
    average: Type.Union([Type.Number(), Type.Null()]),
    count: Type.Integer(),
  }),
  network: Type.Object({
    average: Type.Union([Type.Number(), Type.Null()]),
    count: Type.Integer(),
  }),
  organisation: Type.Object({
    average: Type.Union([Type.Number(), Type.Null()]),
    count: Type.Integer(),
  }),
  overall: Type.Object({
    average: Type.Union([Type.Number(), Type.Null()]),
    count: Type.Integer(),
  }),
})

export const listFeedbackPayloadSchema = Type.Object({
  entries: Type.Array(
    Type.Object({
      ...createFeedbackPayloadSchema.properties,
      // when staff marked it as dealt with, null while it is open
      handledAt: Type.Union([Type.String(), Type.Null()]),
    }),
  ),
  summary: feedbackSummaryTypebox,
})

export type FeedbackSummary = Static<typeof feedbackSummaryTypebox>
export type ListFeedbackPayloadSchema = Static<typeof listFeedbackPayloadSchema>
