import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MAX_LINES,
  FoodRunPayment,
  foodRunNoteTypebox,
  foodRunQuantityTypebox,
} from './foodRunTypes'

// The person's whole set of lines: it replaces what they had, and an empty list leaves the run
export const linesFoodRunBodySchema = Type.Object({
  payment: Type.Enum(FoodRunPayment),
  lines: Type.Array(
    Type.Object({
      menuItemId: Type.Integer({ minimum: 1 }),
      quantity: foodRunQuantityTypebox,
      note: foodRunNoteTypebox,
    }),
    { maxItems: FOOD_RUN_MAX_LINES },
  ),
})

export type LinesFoodRunBody = Static<typeof linesFoodRunBodySchema>
