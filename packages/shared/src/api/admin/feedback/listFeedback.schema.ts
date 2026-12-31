import { type Static, Type } from '@fastify/type-provider-typebox'
import { createFeedbackPayloadSchema } from './createFeedback.schema'

// the average of one decimal place, null while nobody rated the scale
const scaleSummaryTypebox = Type.Object({
  average: Type.Union([Type.Number(), Type.Null()]),
  count: Type.Integer(),
})

export const feedbackSummaryTypebox = Type.Object({
  food: scaleSummaryTypebox,
  network: scaleSummaryTypebox,
  organisation: scaleSummaryTypebox,
  overall: scaleSummaryTypebox,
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
