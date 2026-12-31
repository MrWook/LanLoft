import { Type, type Static } from '@fastify/type-provider-typebox'

export const FEEDBACK_MAX_LENGTH = 5000
// the length of the column
export const FEEDBACK_USERNAME_MAX_LENGTH = 191

// The fixed scales an attendee rates the party on
export const FEEDBACK_SCALES = [
  'food',
  'network',
  'organisation',
  'overall',
] as const
export type FeedbackScale = (typeof FEEDBACK_SCALES)[number]

export const FEEDBACK_RATING_MIN = 1
export const FEEDBACK_RATING_MAX = 5

const ratingTypebox = Type.Integer({
  minimum: FEEDBACK_RATING_MIN,
  maximum: FEEDBACK_RATING_MAX,
})

export const createFeedbackBodySchema = Type.Object({
  // A text or at least one rating is needed, which the route checks after trimming, so an empty and a blank text fail the same way
  feedback: Type.Optional(Type.String({ maxLength: FEEDBACK_MAX_LENGTH })),
  // the scales an attendee left unrated are missing
  ratings: Type.Optional(
    Type.Object(
      {
        food: Type.Optional(ratingTypebox),
        network: Type.Optional(ratingTypebox),
        organisation: Type.Optional(ratingTypebox),
        overall: Type.Optional(ratingTypebox),
      },
      { additionalProperties: false },
    ),
  ),
  // the nickname is optional
  username: Type.String({ maxLength: FEEDBACK_USERNAME_MAX_LENGTH }),
})

// every scale is there, null where the attendee did not rate it
export const feedbackRatingsTypebox = Type.Object({
  food: Type.Union([Type.Integer(), Type.Null()]),
  network: Type.Union([Type.Integer(), Type.Null()]),
  organisation: Type.Union([Type.Integer(), Type.Null()]),
  overall: Type.Union([Type.Integer(), Type.Null()]),
})

export const createFeedbackPayloadSchema = Type.Object({
  id: Type.Number(),
  ip: Type.String(),
  username: Type.String(),
  feedback: Type.Union([Type.String(), Type.Null()]),
  ratings: feedbackRatingsTypebox,
  createdAt: Type.String(),
})

export type CreateFeedbackBodySchema = Static<typeof createFeedbackBodySchema>
export type CreateFeedbackPayloadSchema = Static<
  typeof createFeedbackPayloadSchema
>
