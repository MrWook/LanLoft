import { addMinutes } from 'date-fns'
import {
  FOOD_RUN_MENU_MAX_ITEMS,
  FoodRunPayment,
  FoodRunStatus,
} from '@repo/shared/src/api/general/foodRuns/foodRunTypes'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { ListFoodRunsPayload } from '@repo/shared/src/api/general/foodRuns/listFoodRuns.schema'
import {
  type LiveUser,
  isSuccess,
  liveUsers,
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  shuffle,
  simUserIds,
  staffUser,
} from './helpers'
import type { ActionContext, ActionResult, SimulationAction } from './types'

const SHOPS = [
  {
    title: 'Pizza Bella',
    menu: [
      { name: 'Margherita', price: 750 },
      { name: 'Salami', price: 850 },
      { name: 'Funghi', price: 850 },
      { name: 'Tonno', price: 950 },
    ],
  },
  {
    title: 'Döner Express',
    menu: [
      { name: 'Döner', price: 700 },
      { name: 'Dürüm', price: 750 },
      { name: 'Pommes', price: 350 },
    ],
  },
  {
    title: 'Asia Wok',
    menu: [
      { name: 'Gebratene Nudeln', price: 800 },
      { name: 'Curry Huhn', price: 900 },
      { name: 'Frühlingsrollen', price: 400 },
    ],
  },
]

// Dishes a joiner may add to the menu of a run, whatever the shop of the run is
const EXTRA_DISHES = [
  { name: 'Calzone', price: 1050 },
  { name: 'Cola', price: 300 },
  { name: 'Tiramisu', price: 450 },
]

// About one joiner in four adds a dish of their own
const EXTRA_DISH_CHANCE = 0.25

const DEADLINE_MINUTES = 90

// The run has enough people for the order once this many joined; it differs by run so the runs are not all alike
const targetPeople = (runId: number) => 3 + (runId % 4)

const openRun = async (
  context: ActionContext,
  attendees: LiveUser[],
): Promise<ActionResult> => {
  const host = pick(context.random, attendees)
  const shop = pick(context.random, SHOPS)
  if (!host || !shop) {
    return 'skipped'
  }
  return await send(context, host, {
    method: 'POST',
    url: '/api/general/food-runs',
    body: {
      title: shop.title,
      description: '',
      deadline: addMinutes(new Date(), DEADLINE_MINUTES).toISOString(),
      menu: shop.menu,
    },
  })
}

export const joinRun = async (
  context: ActionContext,
  run: GetFoodRunResponse,
  joiner: LiveUser,
): Promise<ActionResult> => {
  const menuItemIds = shuffle(context.random, run.menu)
    .slice(0, randomInt(context.random, 1, 2))
    .map((dish) => dish.id)
  // Only a joiner who adds a dish draws one, so the others use up no random number for nothing. A run started without
  // a menu gets its first dish from a joiner, who has nothing to order otherwise
  const extraDish =
    run.menu.length === 0 ||
    (run.menu.length < FOOD_RUN_MENU_MAX_ITEMS &&
      context.random() < EXTRA_DISH_CHANCE)
      ? pick(context.random, EXTRA_DISHES)
      : undefined
  if (extraDish) {
    const added = await context.client.request(joiner, {
      method: 'POST',
      url: `/api/general/food-runs/${String(run.id)}/menu`,
      body: extraDish,
    })
    // A refused dish (menu full, run closed meanwhile) is no reason to stay hungry, the joiner orders from the menu
    if (isSuccess(added.statusCode)) {
      menuItemIds.push((added.json as { id: number }).id)
    }
  }
  // Lines without a dish change nothing, so a joiner whose first dish was refused leaves it be
  if (!menuItemIds.length) {
    return 'skipped'
  }
  return await send(context, joiner, {
    method: 'PUT',
    url: `/api/general/food-runs/${String(run.id)}/lines`,
    body: {
      // a balance share needs money on the balance, cash is paid to the host
      payment: FoodRunPayment.CASH,
      lines: menuItemIds.map((menuItemId) => ({
        menuItemId,
        quantity: randomInt(context.random, 1, 2),
        note: '',
      })),
    },
  })
}

const advanceOpenRun = async (
  context: ActionContext,
  run: GetFoodRunResponse,
  host: LiveUser | undefined,
  attendees: LiveUser[],
): Promise<ActionResult> => {
  // An admin may delete or block the host, then the counter cancels the run so it does not wait forever
  if (!host) {
    const counter = await staffUser(context, 'orders')
    if (!counter) {
      return 'skipped'
    }
    return await send(context, counter, {
      method: 'PUT',
      url: `/api/general/food-runs/${String(run.id)}/status`,
      body: { status: FoodRunStatus.CANCELED },
    })
  }

  const joinedIds = new Set(run.people.map((person) => person.userId))
  const joiner = pick(
    context.random,
    attendees.filter((attendee) => !joinedIds.has(attendee.id)),
  )
  const isOpenForLines = Date.parse(run.deadline) > Date.now()
  if (joiner && isOpenForLines && run.people.length < targetPeople(run.id)) {
    return await joinRun(context, run, joiner)
  }

  return await send(context, host, {
    method: 'PUT',
    url: `/api/general/food-runs/${String(run.id)}/status`,
    body: {
      status: run.people.length
        ? FoodRunStatus.ORDERED
        : FoodRunStatus.CANCELED,
    },
  })
}

const advanceOrderedRun = async (
  context: ActionContext,
  run: GetFoodRunResponse,
  host: LiveUser | undefined,
): Promise<ActionResult> => {
  const manager = host ?? (await staffUser(context, 'orders'))
  if (!manager) {
    return 'skipped'
  }
  // The host collects the cash shares at the door; the own share and the booked ones are no cash to collect
  const unpaid = run.people.find(
    (person) =>
      person.userId !== run.host?.id &&
      person.chargedAmount === 0 &&
      person.share > 0 &&
      person.paidAt === null,
  )
  if (unpaid) {
    return await send(context, manager, {
      method: 'PUT',
      url: `/api/general/food-runs/${String(run.id)}/participants/${String(unpaid.userId)}/paid`,
      body: { paid: true, payment: unpaid.payment, share: unpaid.share },
    })
  }
  return await send(context, manager, {
    method: 'PUT',
    url: `/api/general/food-runs/${String(run.id)}/status`,
    body: { status: FoodRunStatus.DELIVERED },
  })
}

// One step of a food run of the simulation: open one, someone joins with their dishes, the host sends the order, marks
// the cash shares as paid and finally the food arrives
const foodRun: SimulationAction = {
  name: 'foodRun',
  weight: 3,
  async run(context) {
    const attendees = await presentAttendees(context)
    const reader = pick(context.random, attendees)
    if (!reader) {
      return 'skipped'
    }
    const list = await read(context, reader, '/api/general/food-runs')
    if ('result' in list) {
      return list.result
    }

    // the runs of real hosts are none of the simulation's business, so the host of each active run is read
    const ids = simUserIds(context)
    const active = (list.data as ListFoodRunsPayload).filter(
      (entry) =>
        entry.status === FoodRunStatus.OPEN ||
        entry.status === FoodRunStatus.ORDERED,
    )
    for (const entry of active) {
      const details = await read(
        context,
        reader,
        `/api/general/food-runs/${String(entry.id)}`,
      )
      if ('result' in details) {
        return details.result
      }
      const run = details.data as GetFoodRunResponse
      // a run whose host was deleted has no host left, the simulation only takes it on when it opened it
      if (!run.host || !ids.has(run.host.id)) {
        continue
      }
      // the host may have left the party meanwhile, they still finish the run they hold
      const hostId = run.host.id
      const live = await liveUsers(context)
      const host = live.find((user) => user.id === hostId)
      return run.status === FoodRunStatus.OPEN
        ? await advanceOpenRun(context, run, host, attendees)
        : await advanceOrderedRun(context, run, host)
    }

    return await openRun(context, attendees)
  },
}

export default foodRun
