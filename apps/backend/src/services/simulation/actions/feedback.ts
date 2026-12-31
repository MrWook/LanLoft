import { pick, presentAttendees, read, send, staffUser } from './helpers'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import type { SimulationAction } from './types'

export const SIM_FEEDBACK = [
  'Super Orga, gerne wieder!',
  'Das WLAN war abends langsam',
  'Mehr vegetarisches Essen bitte',
  'Die Turniere haben Spaß gemacht',
]

const ANONYMOUS_CHANCE = 0.4
// The feedback page is not flooded: the action stops once this many of its own texts exist.
const MAX_SIMULATED_FEEDBACK = 20

// Feedback is public and takes any name, so some attendees send it anonymously with an empty one.
const feedback: SimulationAction = {
  name: 'feedback',
  weight: 1,
  async run(context) {
    const attendee = pick(context.random, await presentAttendees(context))
    const text = pick(context.random, SIM_FEEDBACK)
    if (!attendee || !text) {
      return 'skipped'
    }
    // Only the orga may list feedback, so without one the cap cannot be checked and nothing is sent.
    const orga = await staffUser(context, 'orga')
    if (!orga) {
      return 'skipped'
    }
    const list = await read(context, orga, '/api/admin/feedback')
    if ('result' in list) {
      return list.result
    }
    const sentCount = (list.data as ListFeedbackPayloadSchema).entries.filter(
      (row) => row.feedback !== null && SIM_FEEDBACK.includes(row.feedback),
    ).length
    if (sentCount >= MAX_SIMULATED_FEEDBACK) {
      return 'skipped'
    }
    const isAnonymous = context.random() < ANONYMOUS_CHANCE
    return await send(context, attendee, {
      method: 'POST',
      url: '/api/admin/feedback',
      body: {
        feedback: text,
        username: isAnonymous ? '' : (attendee.nickname ?? attendee.username),
      },
    })
  },
}

export default feedback
