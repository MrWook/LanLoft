import { type Static, Type } from '@fastify/type-provider-typebox'
import { partyRecapSchema } from './partyRecap.schema'

// The recap of the running party as the archive would store it now
export const partyRecapLivePayloadSchema = Type.Object({
  recap: partyRecapSchema,
})

export type PartyRecapLivePayload = Static<typeof partyRecapLivePayloadSchema>
