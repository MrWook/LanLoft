import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  foodRunDescriptionTypebox,
  foodRunMenuNameTypebox,
  foodRunPriceTypebox,
  foodRunTitleTypebox,
} from './foodRunTypes'

// The menu lists only the dishes the host changed (with their id) and the new ones (without), and the removed ones go by
// their id. A dish the body does not mention stays as it is, since participants add and change dishes while the host's
// dialog is open, and a save of the menu as the dialog saw it would delete or revert theirs.
export const editFoodRunBodySchema = Type.Object({
  title: foodRunTitleTypebox,
  description: foodRunDescriptionTypebox,
  deadline: Type.String({ format: 'date-time' }),
  menu: Type.Array(
    Type.Object({
      id: Type.Optional(Type.Integer({ minimum: 1 })),
      name: foodRunMenuNameTypebox,
      price: foodRunPriceTypebox,
    }),
    { maxItems: FOOD_RUN_MENU_MAX_ITEMS },
  ),
  removedMenuItemIds: Type.Array(Type.Integer({ minimum: 1 }), {
    maxItems: FOOD_RUN_MENU_MAX_ITEMS,
    uniqueItems: true,
  }),
})

export type EditFoodRunBody = Static<typeof editFoodRunBodySchema>
