import {
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'

export type FoodRunPaymentState =
  | 'host'
  | 'charged'
  | 'refunded'
  | 'balance'
  | 'cashPaid'
  | 'cashOpen'
  | 'cashHandBack'

export interface FoodRunPaymentFacts {
  status: FoodRunStatus
  isHost: boolean
  payment: FoodRunPayment
  chargedAmount: number
  paidAt: string | null
}

// Where a participant's share stands. The run's page shows it for everyone, the list for the viewer's own share.
export const foodRunPaymentState = (
  facts: Readonly<FoodRunPaymentFacts>,
): FoodRunPaymentState | null => {
  // The host paid the shop and is credited with the shares of the others, so their own share settles itself.
  if (facts.isHost) {
    return 'host'
  }
  if (facts.chargedAmount > 0) {
    return facts.status === FoodRunStatus.CANCELED ? 'refunded' : 'charged'
  }
  // Nobody owes anything on a canceled run, but cash already paid to the host has to be handed back by hand, so the
  // host needs to see whom to pay. Nothing can be marked anymore, so the state is no cash state.
  if (facts.status === FoodRunStatus.CANCELED) {
    return facts.paidAt ? 'cashHandBack' : null
  }
  // The balance is charged when the order goes out. A balance payer whom nothing was charged by then fell back to
  // cash, since the balance did not cover the share.
  if (
    facts.status === FoodRunStatus.OPEN &&
    facts.payment === FoodRunPayment.BALANCE
  ) {
    return 'balance'
  }
  return facts.paidAt ? 'cashPaid' : 'cashOpen'
}
