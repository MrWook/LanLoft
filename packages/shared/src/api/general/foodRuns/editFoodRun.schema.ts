import { type Static, Type } from '@fastify/type-provider-typebox'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  foodRunDescriptionTypebox,
  foodRunMenuNameTypebox,
  foodRunPriceTypebox,
  foodRunTitleTypebox,
} from './foodRunTypes'

// The edit names only what the host changed: the new dishes, the fields of a dish the host changed and the removed
// dishes by their id. A dish or a field the body does not mention stays as it is, since participants add and change
// dishes while the host's dialog is open, and a save of the menu as the dialog saw it would delete or revert theirs.
export const editFoodRunBodySchema = Type.Object({
  title: foodRunTitleTypebox,
  description: foodRunDescriptionTypebox,
  deadline: Type.String({ format: 'date-time' }),
  addedMenuItems: Type.Array(
    Type.Object({
      name: foodRunMenuNameTypebox,
      price: foodRunPriceTypebox,
    }),
    { maxItems: FOOD_RUN_MENU_MAX_ITEMS },
  ),
  changedMenuItems: Type.Array(
    Type.Object(
      {
        id: Type.Integer({ minimum: 1 }),
        name: Type.Optional(foodRunMenuNameTypebox),
        price: Type.Optional(foodRunPriceTypebox),
      },
      { minProperties: 2 },
    ),
    { maxItems: FOOD_RUN_MENU_MAX_ITEMS },
  ),
  removedMenuItemIds: Type.Array(Type.Integer({ minimum: 1 }), {
    maxItems: FOOD_RUN_MENU_MAX_ITEMS,
    uniqueItems: true,
  }),
})

export type EditFoodRunBody = Static<typeof editFoodRunBodySchema>
