import { type Static, Type } from '@fastify/type-provider-typebox'
import { BalanceTransactionKind } from './orderTypes'

// One booking on a balance, in cents: a top-up and a refund are positive, a payout and a payment negative
export const balanceTransactionTypebox = Type.Object({
  id: Type.Integer(),
  kind: Type.Enum(BalanceTransactionKind),
  amount: Type.Integer(),
  orderId: Type.Union([Type.Integer(), Type.Null()]),
  // the food run a payment, credit or refund of a run belongs to, null once the run is gone
  foodRunId: Type.Union([Type.Integer(), Type.Null()]),
  createdAt: Type.String({ format: 'date-time' }),
})

// The attendee's own balance with the latest bookings, newest first
export const ownBalancePayloadSchema = Type.Object({
  balance: Type.Integer(),
  hasCard: Type.Boolean(),
  transactions: Type.Array(balanceTransactionTypebox),
})

export type BalanceTransaction = Static<typeof balanceTransactionTypebox>
export type OwnBalancePayload = Static<typeof ownBalancePayloadSchema>
