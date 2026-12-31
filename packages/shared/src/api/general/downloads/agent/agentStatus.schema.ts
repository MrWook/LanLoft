import { Type, type Static } from '@fastify/type-provider-typebox'
import { agentDownloadReportBodySchema } from './agentDownloadReport.schema'

export const agentStatusPayloadSchema = Type.Object({
  // whether the agent's heartbeat is recent
  online: Type.Boolean(),
  roles: agentDownloadReportBodySchema.properties.roles,
  // null until the agent reported once
  freeBytes: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
  looseFiles: agentDownloadReportBodySchema.properties.looseFiles,
  // the downloads the agent could not fetch, because the fetch failed or the disk is too full
  refused: Type.Array(Type.Integer()),
})
export type AgentStatusPayload = Static<typeof agentStatusPayloadSchema>
