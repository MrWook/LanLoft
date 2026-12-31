import type { FastifyRequest } from 'fastify'
import type { AuditScope } from '@repo/shared/src/api/admin/auditLog/listAuditLog.schema'

export interface AuditBalanceBooking {
  userId: number
  // Signed: a charge or payout is negative, a top-up, credit or refund positive.
  amount: number
  balance: { from: number; to: number }
}

export interface AuditDetail {
  targetId?: number | null
  scope?: AuditScope
  change?: Record<string, unknown>
  // The row names no user id, as the id may belong to someone else by the time it is written, e.g. after a restore
  // replaced the users; the name in the row and the change still say who it was
  isWithoutUserId?: boolean
  // The view the row names when it is not the one the request ran in: the start of a view carries the new group, and
  // the logout, which reads no session user, the group of the token.
  viewAsGroupId?: number | null
}

type AuditState = AuditDetail & { isForced: boolean; answerId: number | null }

// Kept outside the request object so routes work in specs that never register the audit plugin.
const states = new WeakMap<FastifyRequest, AuditState>()

const stateOf = (request: FastifyRequest): AuditState => {
  let state = states.get(request)
  if (!state) {
    state = { isForced: false, answerId: null }
    states.set(request, state)
  }
  return state
}

export const auditRequest = (
  request: FastifyRequest,
  detail: AuditDetail = {},
): void => {
  const state = stateOf(request)
  state.isForced = true
  if (detail.targetId !== undefined) state.targetId = detail.targetId
  if (detail.scope !== undefined) state.scope = detail.scope
  if (detail.isWithoutUserId !== undefined) {
    state.isWithoutUserId = detail.isWithoutUserId
  }
  if (detail.viewAsGroupId !== undefined) {
    state.viewAsGroupId = detail.viewAsGroupId
  }
  if (detail.change !== undefined) {
    state.change = { ...state.change, ...detail.change }
  }
}

// The group an admin views the app as, if the request runs in a view.
export const readViewAsGroupId = (request: FastifyRequest): number | null =>
  request.user?.viewAs?.permissionGroupId ?? null

export const readAudit = (request: FastifyRequest): AuditState | undefined =>
  states.get(request)

export const setAnswerId = (
  request: FastifyRequest,
  id: number | null,
): void => {
  stateOf(request).answerId = id
}
