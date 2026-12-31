import { type Static, Type } from '@fastify/type-provider-typebox'
import { partyRecapSchema } from './partyRecap.schema'

export const partyDetailParamsSchema = Type.Object({
  id: Type.Integer(),
})

export const partyDetailPayloadSchema = Type.Object({
  id: Type.Integer(),
  name: Type.String(),
  start: Type.String({ format: 'date-time' }),
  end: Type.String({ format: 'date-time' }),
  createdAt: Type.String({ format: 'date-time' }),
  recap: partyRecapSchema,
})

export type PartyDetailPayload = Static<typeof partyDetailPayloadSchema>
