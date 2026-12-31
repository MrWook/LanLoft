import { type Static } from '@fastify/type-provider-typebox'
import { listFeedbackPayload } from '../../../db/schema/independent/feedback'

export const listFeedbackPayloadSchema = listFeedbackPayload

export type ListFeedbackPayload = Static<typeof listFeedbackPayloadSchema>
