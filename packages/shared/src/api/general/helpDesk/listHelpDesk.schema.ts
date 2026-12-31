import { type Static, Type } from '@fastify/type-provider-typebox'
import { helpDeskTicketEntry } from './helpDeskFields.schema'

export const listHelpDeskPayloadSchema = Type.Object({
  tickets: Type.Array(helpDeskTicketEntry),
})
export type ListHelpDeskPayloadSchema = Static<typeof listHelpDeskPayloadSchema>
