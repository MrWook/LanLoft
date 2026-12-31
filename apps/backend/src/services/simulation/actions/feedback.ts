import {
  FEEDBACK_RATING_MAX,
  FEEDBACK_RATING_MIN,
  FEEDBACK_SCALES,
  type CreateFeedbackBodySchema,
} from '@repo/shared/src/api/admin/feedback/createFeedback.schema'
import {
  pick,
  presentAttendees,
  randomInt,
  read,
  send,
  staffUser,
} from './helpers'
import type { ListFeedbackPayloadSchema } from '@repo/shared/src/api/admin/feedback/listFeedback.schema'
import type { SimulationAction } from './types'

export const SIM_FEEDBACK = [
  'Super Orga, gerne wieder!',
  'Das WLAN war abends langsam',
  'Mehr vegetarisches Essen bitte',
  'Die Turniere haben Spaß gemacht',
]

const ANONYMOUS_CHANCE = 0.4
const RATING_CHANCE = 0.6
// The feedback page is not flooded: the action stops once this many of its own texts exist.
const MAX_SIMULATED_FEEDBACK = 20

// Some feedback comes with stars, each scale rated or left out on its own, so the summaries of the pages have values.
const randomRatings = (
  random: () => number,
): NonNullable<CreateFeedbackBodySchema['ratings']> => {
  const ratings: NonNullable<CreateFeedbackBodySchema['ratings']> = {}
  if (random() >= RATING_CHANCE) {
    return ratings
  }
  for (const scale of FEEDBACK_SCALES) {
    if (random() < 0.7) {
      ratings[scale] = randomInt(
        random,
        FEEDBACK_RATING_MIN,
        FEEDBACK_RATING_MAX,
      )
    }
  }
  return ratings
}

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
        ratings: randomRatings(context.random),
        username: isAnonymous ? '' : (attendee.nickname ?? attendee.username),
      },
    })
  },
}

export default feedback
