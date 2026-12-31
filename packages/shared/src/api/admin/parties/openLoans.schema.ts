import { type Static, Type } from '@fastify/type-provider-typebox'

// A thing of the board that is lent out, which the archive deletes with the board. The names are the nicknames, or
// the usernames without one.
const openLoanEntry = Type.Object({
  id: Type.Integer(),
  title: Type.String(),
  owner: Type.String(),
  borrower: Type.String(),
  lentAt: Type.Union([Type.String({ format: 'date-time' }), Type.Null()]),
})
export type OpenLoanEntry = Static<typeof openLoanEntry>

export const openLoansPayloadSchema = Type.Object({
  loans: Type.Array(openLoanEntry),
})
export type OpenLoansPayload = Static<typeof openLoansPayloadSchema>
