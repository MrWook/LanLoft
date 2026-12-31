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

// How many bookings one page of a balance history holds
export const BALANCE_TRANSACTIONS_PAGE_SIZE = 50

// A balance history is paged newest first by the time and the id of a booking. `before` names the oldest booking the
// viewer has, and the page continues below it; without it, the page starts with the newest booking.
export const balanceTransactionsQuerySchema = Type.Object({
  before: Type.Optional(Type.Integer({ minimum: 1 })),
})

// One page of a balance history, newest first, and whether older bookings follow
export const balanceTransactionsPageTypebox = Type.Object({
  transactions: Type.Array(balanceTransactionTypebox),
  hasMore: Type.Boolean(),
})

// The attendee's own balance with a page of the bookings
export const ownBalancePayloadSchema = Type.Object({
  balance: Type.Integer(),
  hasCard: Type.Boolean(),
  ...balanceTransactionsPageTypebox.properties,
})

export type BalanceTransaction = Static<typeof balanceTransactionTypebox>
export type BalanceTransactionsQuery = Static<
  typeof balanceTransactionsQuerySchema
>
export type BalanceTransactionsPage = Static<
  typeof balanceTransactionsPageTypebox
>
export type OwnBalancePayload = Static<typeof ownBalancePayloadSchema>
