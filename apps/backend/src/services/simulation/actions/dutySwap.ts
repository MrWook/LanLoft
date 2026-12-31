import type { ListDutyPayloadSchema } from '@repo/shared/src/api/general/duty/listDuty.schema'
import { isSimShift, toDutyResult } from './duty'
import { liveUsers, pick, read, send } from './helpers'
import type { ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/general/duty'

// One step of a shift swap on the simulation's own shifts: the holder of one that has not started offers it, or
// another simulated user takes one that is offered. Every group holds the swap permissions, so any of them may take.
// Only a shift a simulated user holds is offered or taken: an admin may have handed one of its shifts to a real user.
const dutySwap: SimulationAction = {
  name: 'dutySwap',
  weight: 1,
  async run(context) {
    const users = await liveUsers(context)
    const reader = users.at(0)
    if (!reader) {
      return 'skipped'
    }
    const list = await read(context, reader, BASE_URL)
    if ('result' in list) {
      return list.result
    }

    const now = new Date()
    const upcoming = (list.data as ListDutyPayloadSchema).shifts.filter(
      (shift) => isSimShift(shift) && new Date(shift.start) > now,
    )
    const byId = new Map(users.map((user) => [user.id, user]))

    const moves: (() => Promise<ActionResult>)[] = []
    const toOffer = pick(
      context.random,
      upcoming.filter(
        (shift) => !shift.offered && shift.user && byId.has(shift.user.id),
      ),
    )
    const holder = toOffer?.user ? byId.get(toOffer.user.id) : undefined
    if (toOffer && holder) {
      moves.push(async () =>
        toDutyResult(
          await send(context, holder, {
            method: 'POST',
            url: `${BASE_URL}/${String(toOffer.id)}/offer`,
          }),
        ),
      )
    }
    const offered = pick(
      context.random,
      upcoming.filter(
        (shift) => shift.offered && shift.user && byId.has(shift.user.id),
      ),
    )
    const taker = pick(
      context.random,
      users.filter((user) => user.id !== offered?.user?.id),
    )
    if (offered && taker) {
      moves.push(async () =>
        toDutyResult(
          await send(context, taker, {
            method: 'POST',
            url: `${BASE_URL}/${String(offered.id)}/take`,
          }),
        ),
      )
    }

    const move = pick(context.random, moves)
    return await (move ? move() : 'skipped')
  },
}

export default dutySwap
