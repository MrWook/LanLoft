import { addMinutes } from 'date-fns'
import { Value } from 'typebox/value'
import {
  isTimetableActivity,
  type ListTimetablePayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/listTimetable.schema'
import {
  listTimetableRemindersPayloadSchema,
  type ListTimetableRemindersPayloadSchema,
} from '@repo/shared/src/api/gaming/timetable/listTimetableReminders.schema'
import type { CreateTimetablePayloadSchema } from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import {
  isSuccess,
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  staffUser,
  toResult,
} from './helpers'
import { createStart, shiftable, upcoming } from './rollingWindow'
import type { ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/gaming/timetable'
const TIMETABLE_AHEAD = 3
const HORIZON_MS = 2 * 3_600_000
const SHIFT_MINUTES = 15

export const SIM_TIMETABLE_TITLES = [
  'CS2 Turnier',
  'Pizza-Pause',
  'Retro-Ecke',
  'Mario Kart Session',
  'Quiz-Runde',
]
// An entry has no author column, so the simulation knows its own entries by these titles and by the ids it got when it
// created them; a real entry with the same title is left alone. Kept across runs, as the entries of an earlier run
// stay in the list. The ids live in memory only, so after a server restart the earlier entries count as real and stay
// until the next party archive wipes them.
const createdIds = new Set<number>()

const isReminderList = (
  data: unknown,
): data is ListTimetableRemindersPayloadSchema =>
  Value.Check(listTimetableRemindersPayloadSchema, data)

// One step of the timetable: the orga keeps entries coming up, then moves, clears or an attendee reminds of one
const timetable: SimulationAction = {
  name: 'timetable',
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

    const now = new Date()
    // The list also holds the starts of the tournaments, which the simulation does not plan
    const own = (list.data as ListTimetablePayloadSchema)
      .filter(isTimetableActivity)
      .filter(
        (entry) =>
          SIM_TIMETABLE_TITLES.includes(entry.title) &&
          createdIds.has(entry.id),
      )
      .map((entry) => ({
        ...entry,
        start: new Date(entry.start),
        end: new Date(entry.end),
      }))

    const start = createStart(own, now, HORIZON_MS, TIMETABLE_AHEAD)
    if (start) {
      const title = pick(context.random, SIM_TIMETABLE_TITLES)
      const created = await context.client.request(orga, {
        method: 'POST',
        url: BASE_URL,
        body: {
          title,
          details: '',
          start: start.toISOString(),
          end: addMinutes(
            start,
            randomInt(context.random, 30, 90),
          ).toISOString(),
        },
      })
      if (isSuccess(created.statusCode)) {
        createdIds.add((created.json as CreateTimetablePayloadSchema).id)
      }
      return toResult(created.statusCode)
    }

    const ended = own.filter((entry) => entry.end <= now)
    const coming = upcoming(own, now, HORIZON_MS)
    const moves: (() => Promise<ActionResult>)[] = []
    const shifted = shiftable(own, now, HORIZON_MS, SHIFT_MINUTES * 60_000)
    if (shifted) {
      moves.push(() =>
        send(context, orga, {
          method: 'PUT',
          url: `${BASE_URL}/${String(shifted.id)}`,
          body: {
            title: shifted.title,
            details: shifted.details,
            start: addMinutes(shifted.start, SHIFT_MINUTES).toISOString(),
            end: addMinutes(shifted.end, SHIFT_MINUTES).toISOString(),
            loaded: {
              title: shifted.title,
              details: shifted.details,
              start: shifted.start.toISOString(),
              end: shifted.end.toISOString(),
            },
          },
        }),
      )
    }
    const old = pick(context.random, ended)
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
    const target = pick(context.random, coming)
    const attendee = pick(context.random, await presentAttendees(context))
    if (target && attendee) {
      moves.push(async () => {
        const reminders = await read(context, attendee, `${BASE_URL}/reminders`)
        if ('result' in reminders) {
          return reminders.result
        }
        if (!isReminderList(reminders.data)) {
          return 'skipped'
        }
        const isReminded = reminders.data.timetableIds.includes(target.id)
        return await send(context, attendee, {
          method: 'PUT',
          url: `${BASE_URL}/${String(target.id)}/remind`,
          body: { remind: !isReminded },
        })
      })
    }

    const move = pick(context.random, moves)
    return await (move ? move() : 'skipped')
  },
}

export default timetable
