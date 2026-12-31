import type { EditFoodRunBody } from '@repo/shared/src/api/general/foodRuns/editFoodRun.schema'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import FoodRunError from './FoodRunError'

// Who changes a dish: a manager may touch any dish, everyone else only their own
export interface MenuItemActor {
  userId: number
  isManager: boolean
}

// What the host's edit does to the menu as it is under the run's lock
export interface MenuEditPlan {
  // the removed dishes of this run; an id of another run, or one already gone, is left out
  removedIds: number[]
  // the changed dishes of this run that still exist and name a field to set
  changed: EditFoodRunBody['changedMenuItems']
  // the changed ids that are no dish of this run: gone meanwhile, or of another run, which the caller tells apart
  missingIds: number[]
  // the changed dishes whose price differs from the stored one
  repricedIds: number[]
  // how many dishes the menu holds after the edit
  menuSize: number
}

// Plans the host's edit against the run's dishes. A dish the body does not mention stays as it is, so a dialog opened
// before a participant added or changed a dish neither deletes nor reverts it. A changed dish that is also removed is
// refused, since the body contradicts itself.
export function planMenuEdit(
  existing: { id: number; price: number }[],
  body: Pick<
    EditFoodRunBody,
    'addedMenuItems' | 'changedMenuItems' | 'removedMenuItemIds'
  >,
): MenuEditPlan {
  const existingIds = existing.map((item) => item.id)
  if (
    body.changedMenuItems.some((item) =>
      body.removedMenuItemIds.includes(item.id),
    )
  ) {
    throw new FoodRunError(ErrorCodes.foodRunMenuItemUnknown)
  }
  // An id that is no item of this run is left alone: an item of another run must never go, and one its adder removed
  // while the host's dialog was open is gone already
  const removedIds = existingIds.filter((itemId) =>
    body.removedMenuItemIds.includes(itemId),
  )
  // The body's items aren't closed, so one whose other key is unknown passes `minProperties` without a field to set
  const changed = body.changedMenuItems.filter(
    (item) =>
      existingIds.includes(item.id) &&
      (item.name !== undefined || item.price !== undefined),
  )
  const missingIds = body.changedMenuItems
    .filter((item) => !existingIds.includes(item.id))
    .map((item) => item.id)
  const repricedIds = changed.flatMap((item) =>
    item.price !== undefined &&
    existing.some((old) => old.id === item.id && old.price !== item.price)
      ? [item.id]
      : [],
  )
  return {
    removedIds,
    changed,
    missingIds,
    repricedIds,
    menuSize: existing.length - removedIds.length + body.addedMenuItems.length,
  }
}

// Whether the actor may change or remove the dish now: their own dish while the run accepts lines, any dish for a
// manager while the run is open, also after the deadline. Resolves whether the dish is the actor's own.
export function checkMenuItemAccess(
  dish: { addedByUserId: number | null },
  actor: MenuItemActor,
  run: { isOpen: boolean; isAcceptingLines: boolean },
): { isOwn: boolean } {
  // A dish whose adder is gone is nobody's own
  const isOwn = dish.addedByUserId === actor.userId
  if (!isOwn && !actor.isManager) {
    throw new FoodRunError(ErrorCodes.accessDenied)
  }
  const isAllowed = actor.isManager ? run.isOpen : run.isAcceptingLines
  if (!isAllowed) {
    throw new FoodRunError(ErrorCodes.foodRunNotOpen)
  }
  return { isOwn }
}
