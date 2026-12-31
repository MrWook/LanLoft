import { Type, type Static } from '@fastify/type-provider-typebox'

// The disk space a fetch leaves free, so the machine of the agent never runs full of downloads.
export const DISK_RESERVE_BYTES = 1024 ** 3

export const agentWantedPayloadSchema = Type.Array(
  Type.Object({
    downloadId: Type.Integer(),
    name: Type.String(),
    size: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
    checksum: Type.Union([Type.String(), Type.Null()]),
    // an absolute url the agent fetches the file from
    source: Type.String(),
  }),
)
export type AgentWantedPayload = Static<typeof agentWantedPayloadSchema>
export type AgentWanted = AgentWantedPayload[number]
