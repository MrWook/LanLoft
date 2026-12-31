import { addMinutes } from 'date-fns'
import type { ListDutyPayloadSchema } from '@repo/shared/src/api/general/duty/listDuty.schema'
import type { DutyUsersPayloadSchema } from '@repo/shared/src/api/general/duty/dutyUsers.schema'
import type { createDutyShiftPayloadSchema } from '@repo/shared/src/api/general/duty/createDutyShift.schema'
import type { Static } from '@fastify/type-provider-typebox'
import {
  isSuccess,
  liveUsers,
  pick,
  randomInt,
  read,
  send,
  staffUser,
  toResult,
} from './helpers'
import { createStart } from './rollingWindow'
import type { ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/general/duty'
const HORIZON_MS = 2 * 3_600_000
// A running shift and the next one
const DUTY_AHEAD = 2
// Now and then a shift has nobody, so the roster shows an open shift that the orga fills later
const UNASSIGNED_CHANCE = 0.2

export const SIM_DUTY_TITLES = ['Einlass', 'Theke', 'Technik', 'Aufräumen']
// A shift has no author column, so the simulation knows its own shifts by these titles and by the ids it got when it
// created them; a real shift with the same title is left alone. Kept across runs, as the shifts of an earlier run
// stay in the roster. The ids live in memory only, so after a server restart the earlier shifts count as real and stay
// until the next party archive wipes them.
const createdIds = new Set<number>()

export const isSimShift = (shift: { id: number; title: string }) =>
  SIM_DUTY_TITLES.includes(shift.title) && createdIds.has(shift.id)

export const rememberSimShift = (id: number) => {
  createdIds.add(id)
}

// A 409 of the duty routes is a race the simulation can't avoid: the shift was assigned, taken or withdrawn, or it
// started, between the read and the request. That is a skip and no failure.
export const toDutyResult = (result: ActionResult): ActionResult =>
  typeof result === 'object' && result.statusCode === 409 ? 'skipped' : result

// One step of the duty roster: the orga keeps a shift running and a next one coming, then staffs or clears shifts
const duty: SimulationAction = {
  name: 'duty',
  weight: 2,
  async run(context) {
    const orga = await staffUser(context, 'orga')
    if (!orga) {
      return 'skipped'
    }
    const list = await read(context, orga, BASE_URL)
    if ('result' in list) {
      return list.result
    }
    const dutyUsers = await read(context, orga, `${BASE_URL}/users`)
    if ('result' in dutyUsers) {
      return dutyUsers.result
    }

    // Only a simulated user with a staff role takes a shift
    const staffIds = new Set(
      (await liveUsers(context))
        .filter((user) => user.role !== 'attendee')
        .map((user) => user.id),
    )
    const assignable = (dutyUsers.data as DutyUsersPayloadSchema).users.filter(
      (user) => staffIds.has(user.id),
    )

    const now = new Date()
    const own = (list.data as ListDutyPayloadSchema).shifts
      .filter(isSimShift)
      .map((shift) => ({
        ...shift,
        start: new Date(shift.start),
        end: new Date(shift.end),
      }))

    // The column keeps whole seconds, so the start is cut to one to count as running right away. A new shift follows
    // the chain only while that stays inside the horizon: once an admin deleted the running shift, the chain starts
    // later than now, and a shift behind it would never run or come next, so every run would append another one.
    const start = createStart(
      own,
      new Date(Math.floor(now.getTime() / 1000) * 1000),
      HORIZON_MS,
      DUTY_AHEAD,
    )
    if (start) {
      const person = pick(context.random, assignable)
      const isUnassigned = context.random() < UNASSIGNED_CHANCE
      const created = await context.client.request(orga, {
        method: 'POST',
        url: BASE_URL,
        body: {
          title: pick(context.random, SIM_DUTY_TITLES),
          userId: isUnassigned || !person ? null : person.id,
          start: start.toISOString(),
          end: addMinutes(
            start,
            randomInt(context.random, 60, 120),
          ).toISOString(),
          note: '',
        },
      })
      if (isSuccess(created.statusCode)) {
        rememberSimShift(
          (created.json as Static<typeof createDutyShiftPayloadSchema>).id,
        )
      }
      return toResult(created.statusCode)
    }

    const moves: (() => Promise<ActionResult>)[] = []
    const open = pick(
      context.random,
      own.filter((shift) => shift.user === null && shift.end > now),
    )
    const person = pick(context.random, assignable)
    if (open && person) {
      moves.push(async () =>
        toDutyResult(
          await send(context, orga, {
            method: 'PUT',
            url: `${BASE_URL}/${String(open.id)}`,
            body: {
              title: open.title,
              userId: person.id,
              start: open.start.toISOString(),
              end: open.end.toISOString(),
              note: open.note ?? '',
              expectedUserId: null,
            },
          }),
        ),
      )
    }
    const old = pick(
      context.random,
      own.filter((shift) => shift.end <= now),
    )
    if (old) {
      moves.push(async () => {
        const result = await send(context, orga, {
          method: 'DELETE',
          url: `${BASE_URL}/${String(old.id)}`,
        })
        if (result === 'done') {
          createdIds.delete(old.id)
        }
        return result
      })
    }

    const move = pick(context.random, moves)
    return await (move ? move() : 'skipped')
  },
}

export default duty
