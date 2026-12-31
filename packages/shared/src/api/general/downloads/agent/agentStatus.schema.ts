import { Type, type Static } from '@fastify/type-provider-typebox'
import { agentDownloadReportBodySchema } from './agentDownloadReport.schema'

export const agentStatusPayloadSchema = Type.Object({
  // whether the agent's heartbeat is recent
  online: Type.Boolean(),
  // the last reported ones, kept while the agent is offline; empty until the agent reported
  roles: agentDownloadReportBodySchema.properties.roles,
  // where the links of the page point at, null until the agent reported
  publicUrl: Type.Union([
    agentDownloadReportBodySchema.properties.publicUrl,
    Type.Null(),
  ]),
  // null until the agent reported once
  freeBytes: Type.Union([Type.Integer({ minimum: 0 }), Type.Null()]),
  looseFiles: agentDownloadReportBodySchema.properties.looseFiles,
  // the downloads the agent could not fetch, because the fetch failed or the disk is too full
  refused: Type.Array(Type.Integer()),
})
export type AgentStatusPayload = Static<typeof agentStatusPayloadSchema>
