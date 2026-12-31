import { pick, send, staffUser } from './helpers'
import type { SimulationAction } from './types'

const MESSAGES = [
  'Dinner is here, come and get it at the entrance!',
  'The tournament starts in 15 minutes, please check in.',
  'Please keep the walkways free of cables.',
  'Fresh coffee in the kitchen.',
  'The quiet room is open for anyone who needs a nap.',
]

// The orga tells the whole party something, rarely, as a real orga would
const announcement: SimulationAction = {
  name: 'announcement',
  weight: 1,
  async run(context) {
    const orga = await staffUser(context, 'orga')
    const message = pick(context.random, MESSAGES)
    if (!orga || !message) {
      return 'skipped'
    }
    return await send(context, orga, {
      method: 'POST',
      url: '/api/general/announcements',
      body: { message },
    })
  },
}

export default announcement
