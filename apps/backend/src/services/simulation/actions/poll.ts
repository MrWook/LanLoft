import { addHours } from 'date-fns'
import type { ListPollsPayloadSchema } from '@repo/shared/src/api/general/poll/listPolls.schema'
import type { CreatePollPayloadSchema } from '@repo/shared/src/api/general/poll/createPoll.schema'
import {
  isSuccess,
  pick,
  presentAttendees,
  read,
  send,
  shuffle,
  staffUser,
  toResult,
} from './helpers'
import type { SimulationAction } from './types'

const BASE_URL = '/api/general/poll'

// A poll has no author column, so the simulation knows its own polls by these titles and by the ids it got when it
// created them; a real poll with the same title is left alone.
const POLLS: { title: string; items: string[]; multiSelect: boolean }[] = [
  {
    title: 'What should we order for dinner?',
    items: ['Pizza', 'Burgers', 'Sushi', 'Doner'],
    multiSelect: false,
  },
  {
    title: 'Which game for the next tournament?',
    items: ['Counter-Strike 2', 'Warcraft III', 'Rocket League', 'Trackmania'],
    multiSelect: true,
  },
  {
    title: 'When do we start the night session?',
    items: ['22:00', '23:00', 'Midnight'],
    multiSelect: false,
  },
]
const TITLES = new Set(POLLS.map((poll) => poll.title))
// kept across runs, as the polls of an earlier run stay open until they expire
const createdIds = new Set<number>()

// One step of a poll of the orga: it goes up, an attendee votes, and the orga closes it once enough people voted
const poll: SimulationAction = {
  name: 'poll',
  weight: 2,
  async run(context) {
    const orga = await staffUser(context, 'orga')
    const voter = pick(context.random, await presentAttendees(context))
    const reader = voter ?? orga
    if (!reader) {
      return 'skipped'
    }
    const list = await read(context, reader, BASE_URL)
    if ('result' in list) {
      return list.result
    }

    const { serverTime, polls } = list.data as ListPollsPayloadSchema
    const now = new Date(serverTime)
    const open = polls.filter(
      (entry) =>
        TITLES.has(entry.title) &&
        createdIds.has(entry.id) &&
        new Date(entry.expires) > now,
    )
    const current = pick(context.random, open)
    if (!current) {
      const template = pick(context.random, POLLS)
      if (!orga || !template) {
        return 'skipped'
      }
      const created = await context.client.request(orga, {
        method: 'POST',
        url: BASE_URL,
        body: {
          ...template,
          description: '',
          expires: addHours(now, 1).toISOString(),
        },
      })
      if (isSuccess(created.statusCode)) {
        createdIds.add((created.json as CreatePollPayloadSchema).id)
      }
      return toResult(created.statusCode)
    }

    // the target differs from poll to poll, but stays the same for one, so the run repeats itself
    const target = 5 + (current.id % 10)
    if (orga && current.voters >= target) {
      return await send(context, orga, {
        method: 'PUT',
        url: `${BASE_URL}/${String(current.id)}/close`,
      })
    }
    if (!voter || current.ownVotes.length) {
      return 'skipped'
    }
    const count = current.multiSelect ? 2 : 1
    const itemIds = shuffle(context.random, current.items)
      .slice(0, count)
      .map((item) => item.id)
    return await send(context, voter, {
      method: 'POST',
      url: `${BASE_URL}/${String(current.id)}/vote`,
      body: { itemIds },
    })
  },
}

export default poll
