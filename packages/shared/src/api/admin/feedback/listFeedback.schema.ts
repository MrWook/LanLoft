import { type Static, Type } from '@fastify/type-provider-typebox'
import { createFeedbackPayloadSchema } from './createFeedback.schema'

export const listFeedbackPayloadSchema = Type.Array(createFeedbackPayloadSchema)

export type ListFeedbackPayloadSchema = Static<typeof listFeedbackPayloadSchema>
