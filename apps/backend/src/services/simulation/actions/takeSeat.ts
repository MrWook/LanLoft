import type { ListSeatingPayloadSchema } from '@repo/shared/src/api/general/seating/seatingPlan.schema'
import { pick, presentAttendees, read, send } from './helpers'
import type { SimulationAction } from './types'

// An attendee who arrived without a seat sits down on a free one. An admin may edit or drop the plan meanwhile, so the
// plan is read again on every call.
const takeSeat: SimulationAction = {
  name: 'takeSeat',
  weight: 6,
  async run(context) {
    const attendees = await presentAttendees(context)
    const reader = pick(context.random, attendees)
    if (!reader) {
      return 'skipped'
    }
    const seating = await read(context, reader, '/api/general/seating')
    if ('result' in seating) {
      return seating.result
    }
    const { plan } = seating.data as ListSeatingPayloadSchema
    if (!plan) {
      return 'skipped'
    }

    const seats = plan.elements.flatMap((element) => element.seats)
    const seatedIds = new Set(
      seats.flatMap((seat) => (seat.occupant ? [seat.occupant.id] : [])),
    )
    const standing = pick(
      context.random,
      attendees.filter((attendee) => !seatedIds.has(attendee.id)),
    )
    const seat = pick(
      context.random,
      seats.filter((candidate) => candidate.occupant === null),
    )
    if (!standing || !seat) {
      return 'skipped'
    }

    return await send(context, standing, {
      method: 'PUT',
      url: '/api/general/seating/own-seat',
      body: { seatId: seat.id },
    })
  },
}

export default takeSeat
