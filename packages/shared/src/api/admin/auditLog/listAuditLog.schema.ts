import { type Static, Type } from '@fastify/type-provider-typebox'

export const auditScopeSchema = Type.Union([
  Type.Literal('attendee'),
  Type.Literal('staff'),
])

export type AuditScope = Static<typeof auditScopeSchema>

// a missing scope means both
export interface AuditLogFilter {
  username?: string
  routeName?: string
  targetId?: number
  scope?: AuditScope
  beforeId?: number
}
