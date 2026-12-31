import { Type } from '@fastify/type-provider-typebox'
import {
  ORDER_DESCRIPTION_MAX_LENGTH,
  ORDER_LINE_MAX_QUANTITY,
  ORDER_NAME_MAX_LENGTH,
  ORDER_NOTE_MAX_LENGTH,
  ORDER_PRICE_MAX,
} from '../orders/orderTypes'

export enum FoodRunStatus {
  OPEN = 'open',
  ORDERED = 'ordered',
  DELIVERED = 'delivered',
  CANCELED = 'canceled',
}

// How a participant pays their share: from the balance at send time, or in cash to the host
export enum FoodRunPayment {
  BALANCE = 'balance',
  CASH = 'cash',
}

export const FOOD_RUN_TITLE_MAX_LENGTH = 64
export const FOOD_RUN_MENU_MAX_ITEMS = 50
// Lines per person
export const FOOD_RUN_MAX_LINES = 20

// A run goes from open to ordered to delivered, and the host cancels an open or an ordered one. A delivered run cannot
// be canceled, because the food was eaten and the shop is paid.
export const isFoodRunStatusChangeAllowed = (
  from: FoodRunStatus,
  to: FoodRunStatus,
): boolean => {
  switch (from) {
    case FoodRunStatus.OPEN:
      return to === FoodRunStatus.ORDERED || to === FoodRunStatus.CANCELED
    case FoodRunStatus.ORDERED:
      return to === FoodRunStatus.DELIVERED || to === FoodRunStatus.CANCELED
    default:
      return false
  }
}

// The server decides on its own clock, so a page that still shows the form after the deadline gets refused
export const isFoodRunAcceptingLines = (
  run: { status: FoodRunStatus; deadline: string },
  now: Date,
): boolean =>
  run.status === FoodRunStatus.OPEN && now.getTime() < Date.parse(run.deadline)

export const foodRunPriceTypebox = Type.Integer({
  minimum: 0,
  maximum: ORDER_PRICE_MAX,
})
// A title or a name of only spaces would be stored trimmed to nothing
export const foodRunTitleTypebox = Type.String({
  minLength: 1,
  pattern: '\\S',
  maxLength: FOOD_RUN_TITLE_MAX_LENGTH,
})
export const foodRunDescriptionTypebox = Type.String({
  maxLength: ORDER_DESCRIPTION_MAX_LENGTH,
})
export const foodRunMenuNameTypebox = Type.String({
  minLength: 1,
  pattern: '\\S',
  maxLength: ORDER_NAME_MAX_LENGTH,
})
export const foodRunQuantityTypebox = Type.Integer({
  minimum: 1,
  maximum: ORDER_LINE_MAX_QUANTITY,
})
export const foodRunNoteTypebox = Type.String({
  maxLength: ORDER_NOTE_MAX_LENGTH,
})
