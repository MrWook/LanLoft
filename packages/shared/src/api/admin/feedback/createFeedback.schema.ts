import { Type, type Static } from '@fastify/type-provider-typebox'
import { insertFeedbackSchema } from '../../../db/schema/independent/feedback'

export const createFeedbackBodySchema = Type.Pick(insertFeedbackSchema, [
  'feedback',
  'username',
])

export const createFeedbackPayloadSchema = insertFeedbackSchema

export type CreateFeedbackBodySchema = Static<typeof createFeedbackBodySchema>
export type CreateFeedbackPayloadSchema = Static<
  typeof createFeedbackPayloadSchema
>
