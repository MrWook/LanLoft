import {
  HELP_DESK_MAX_OPEN_PER_USER,
  HelpDeskCategory,
  HelpDeskStatus,
} from '@repo/shared/src/api/general/helpDesk/helpDeskFields.schema'
import type { ListHelpDeskPayloadSchema } from '@repo/shared/src/api/general/helpDesk/listHelpDesk.schema'
import {
  pick,
  presentAttendees,
  read,
  send,
  simUserIds,
  staffUser,
} from './helpers'
import type { ActionContext, ActionResult, SimulationAction } from './types'

const BASE_URL = '/api/general/help-desk'

// How often the orga works the queue while it holds tickets, so new tickets still come in meanwhile
const HANDLE_CHANCE = 0.6

const REQUESTS: { category: HelpDeskCategory; text: string }[] = [
  { category: HelpDeskCategory.HARDWARE, text: 'My monitor keeps flickering' },
  {
    category: HelpDeskCategory.HARDWARE,
    text: 'Could someone lend me a mouse?',
  },
  { category: HelpDeskCategory.NETWORK, text: 'No link on my network port' },
  {
    category: HelpDeskCategory.NETWORK,
    text: 'The game server is not reachable',
  },
  {
    category: HelpDeskCategory.SUPPLIES,
    text: 'The power strip at my table is full',
  },
  { category: HelpDeskCategory.SUPPLIES, text: 'We are out of toilet paper' },
  {
    category: HelpDeskCategory.OTHER,
    text: 'Where can I put my sleeping bag?',
  },
]

// The orga moves one ticket of a simulated attendee on: claims an open one or closes one it holds
const handle = async (context: ActionContext): Promise<ActionResult> => {
  const orga = await staffUser(context, 'orga')
  if (!orga) {
    return 'skipped'
  }
  const queue = await read(context, orga, BASE_URL)
  if ('result' in queue) {
    return queue.result
  }
  // a real attendee's ticket is left to the real orga
  const ids = simUserIds(context)
  const tickets = (queue.data as ListHelpDeskPayloadSchema).tickets.filter(
    (ticket) => ticket.userId !== null && ids.has(ticket.userId),
  )
  const ticket = pick(
    context.random,
    tickets.filter(
      (entry) =>
        entry.status === HelpDeskStatus.OPEN ||
        (entry.status === HelpDeskStatus.CLAIMED &&
          entry.claimer?.id === orga.id),
    ),
  )
  if (!ticket) {
    return 'skipped'
  }
  const step = ticket.status === HelpDeskStatus.OPEN ? 'claim' : 'close'
  return await send(context, orga, {
    method: 'POST',
    url: `${BASE_URL}/${String(ticket.id)}/${step}`,
  })
}

// An attendee asks the orga for help, at most as often as the open limit lets them
const ask = async (context: ActionContext): Promise<ActionResult> => {
  const asker = pick(context.random, await presentAttendees(context))
  if (!asker) {
    return 'skipped'
  }
  const mine = await read(context, asker, `${BASE_URL}/mine`)
  if ('result' in mine) {
    return mine.result
  }
  const unclosed = (mine.data as ListHelpDeskPayloadSchema).tickets.filter(
    (ticket) => ticket.status !== HelpDeskStatus.CLOSED,
  )
  const request = pick(context.random, REQUESTS)
  if (unclosed.length >= HELP_DESK_MAX_OPEN_PER_USER || !request) {
    return 'skipped'
  }
  // The create takes a multipart form since it may carry a picture; the simulated requests have none.
  const form = new FormData()
  form.append('category', request.category)
  form.append('text', request.text)
  return await send(context, asker, {
    method: 'POST',
    url: BASE_URL,
    body: form,
  })
}

const helpDesk: SimulationAction = {
  name: 'helpDesk',
  weight: 2,
  async run(context) {
    if (context.random() < HANDLE_CHANCE) {
      const result = await handle(context)
      if (result !== 'skipped') {
        return result
      }
    }
    return await ask(context)
  },
}

export default helpDesk
