import { pick, presentAttendees, send } from './helpers'
import type { SimulationAction } from './types'

export const SIM_FEEDBACK = [
  'Super Orga, gerne wieder!',
  'Das WLAN war abends langsam',
  'Mehr vegetarisches Essen bitte',
  'Die Turniere haben Spaß gemacht',
]

const ANONYMOUS_CHANCE = 0.4

// Feedback is public and takes any name, so some attendees send it anonymously with an empty one
const feedback: SimulationAction = {
  name: 'feedback',
  weight: 1,
  async run(context) {
    const attendee = pick(context.random, await presentAttendees(context))
    const text = pick(context.random, SIM_FEEDBACK)
    if (!attendee || !text) {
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
