import { type Static, Type } from '@fastify/type-provider-typebox'
import { listFeedbackSchemaEntry } from '../../../db/schema/independent/feedback'

export const listFeedbackPayloadSchema = Type.Array(listFeedbackSchemaEntry)

export type ListFeedbackPayloadSchema = Static<typeof listFeedbackPayloadSchema>
