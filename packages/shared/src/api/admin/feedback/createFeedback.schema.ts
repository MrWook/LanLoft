import { Type } from '@fastify/type-provider-typebox'
import { insertFeedbackSchema } from '../../../db/schema/independent/feedback'

export const createFeedbackBodySchema = Type.Pick(insertFeedbackSchema, [
  'feedback',
  'username',
])

export const createFeedbackPayloadSchema = insertFeedbackSchema
