import { type Static, Type } from '@fastify/type-provider-typebox'
import { balanceTransactionTypebox } from '../../general/orders/balance.schema'
import {
  expectedPricesTypebox,
  requestedOrderLineTypebox,
} from '../../general/orders/placeOrder.schema'
import {
  BALANCE_AMOUNT_MAX,
  ORDER_MAX_LINES,
} from '../../general/orders/orderTypes'

// What a person or a reader sends as a card's uid, in any notation; the repository normalizes it. The limit is
// generous, so that a long text is refused as an invalid card by the repository, not as a bad request.
export const CARD_UID_INPUT_MAX_LENGTH = 100

const cardUidTypebox = Type.String({
  minLength: 1,
  maxLength: CARD_UID_INPUT_MAX_LENGTH,
})

export const balanceAccountTypebox = Type.Object({
  userId: Type.Integer(),
  username: Type.String(),
  cardUid: Type.Union([Type.String(), Type.Null()]),
  balance: Type.Integer(),
})

export const balanceAccountsPayloadSchema = Type.Array(balanceAccountTypebox)

export const balanceAccountDetailsPayloadSchema = Type.Object({
  ...balanceAccountTypebox.properties,
  transactions: Type.Array(balanceTransactionTypebox),
})

// Who a card belongs to, null for a card nobody holds
export const cardOwnerPayloadSchema = Type.Object({
  userId: Type.Union([Type.Integer(), Type.Null()]),
})

export const cardParamsSchema = Type.Object({ uid: cardUidTypebox })

export const balanceUserParamsSchema = Type.Object({
  userId: Type.Integer({ minimum: 1 }),
})

export const linkCardBodySchema = Type.Object({ uid: cardUidTypebox })

export const bookBalanceBodySchema = Type.Object({
  kind: Type.Union([Type.Literal('topUp'), Type.Literal('payout')]),
  amount: Type.Integer({ minimum: 1, maximum: BALANCE_AMOUNT_MAX }),
})

export const balancePayloadSchema = Type.Object({ balance: Type.Integer() })

// The counter sells to a customer: an order paid from the balance of the card's owner when a card is given
export const sellBodySchema = Type.Object({
  paymentMethodId: Type.Integer({ minimum: 1 }),
  lines: Type.Array(requestedOrderLineTypebox, {
    minItems: 1,
    maxItems: ORDER_MAX_LINES,
  }),
  expectedPrices: expectedPricesTypebox,
  cardUid: Type.Optional(cardUidTypebox),
})

// The new order and the card holder's balance after the sale, whatever the method, null for a sale without a card
export const sellPayloadSchema = Type.Object({
  id: Type.Integer(),
  balance: Type.Union([Type.Integer(), Type.Null()]),
})

export type BalanceAccount = Static<typeof balanceAccountTypebox>
export type BalanceAccountDetails = Static<
  typeof balanceAccountDetailsPayloadSchema
>
export type CardOwnerPayload = Static<typeof cardOwnerPayloadSchema>
export type BookBalanceBody = Static<typeof bookBalanceBodySchema>
export type SellBody = Static<typeof sellBodySchema>
export type SellPayload = Static<typeof sellPayloadSchema>
