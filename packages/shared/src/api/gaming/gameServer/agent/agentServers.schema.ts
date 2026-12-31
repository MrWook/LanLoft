import { Type, type Static } from '@fastify/type-provider-typebox'

export const agentServersPayloadSchema = Type.Array(
  Type.Object({
    id: Type.Integer(),
    gamedigId: Type.String(),
    ip: Type.String(),
    port: Type.String(),
  }),
)
export type AgentServersPayload = Static<typeof agentServersPayloadSchema>
