import { type Static, Type } from '@fastify/type-provider-typebox'

export const auditScopeSchema = Type.Union([
  Type.Literal('attendee'),
  Type.Literal('staff'),
])

export type AuditScope = Static<typeof auditScopeSchema>

export const AUDIT_LOG_PAGE_SIZE = 100

// a missing scope means both
export const listAuditLogQuerystringSchema = Type.Object({
  username: Type.Optional(Type.String({ maxLength: 191 })),
  routeName: Type.Optional(Type.String({ maxLength: 191 })),
  targetId: Type.Optional(Type.Integer({ minimum: 1 })),
  scope: Type.Optional(auditScopeSchema),
  beforeId: Type.Optional(Type.Integer({ minimum: 1 })),
})

export type AuditLogFilter = Static<typeof listAuditLogQuerystringSchema>

export const auditLogEntrySchema = Type.Object({
  id: Type.Integer(),
  createdAt: Type.String({ format: 'date-time' }),
  username: Type.String(),
  method: Type.String(),
  routeName: Type.String(),
  url: Type.String(),
  scope: auditScopeSchema,
  targetId: Type.Union([Type.Integer(), Type.Null()]),
  change: Type.Union([Type.String(), Type.Null()]),
})

export type AuditLogEntry = Static<typeof auditLogEntrySchema>

export const listAuditLogPayloadSchema = Type.Object({
  entries: Type.Array(auditLogEntrySchema),
  hasMore: Type.Boolean(),
  // only the first page (no beforeId) brings the filter options, as finding them scans the whole table
  usernames: Type.Optional(Type.Array(Type.String())),
  routeNames: Type.Optional(Type.Array(Type.String())),
})

export type ListAuditLogPayload = Static<typeof listAuditLogPayloadSchema>
