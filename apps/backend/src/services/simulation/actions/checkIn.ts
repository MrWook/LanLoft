import type { ListAttendancePayloadSchema } from '@repo/shared/src/api/admin/attendance/listAttendance.schema'
import { liveUsers, pick, read, send, staffUser } from './helpers'
import type { SimulationAction } from './types'

// The entrance lets one attendee in: they pay at the door and get checked in at once
const checkIn: SimulationAction = {
  name: 'checkIn',
  weight: 10,
  async run(context) {
    const entrance = await staffUser(context, 'entrance')
    if (!entrance) {
      return 'skipped'
    }
    const attendance = await read(context, entrance, '/api/admin/attendance')
    if ('result' in attendance) {
      return attendance.result
    }

    const attendees = await liveUsers(context, 'attendee')
    const outside = attendees.filter((attendee) =>
      (attendance.data as ListAttendancePayloadSchema).users.some(
        (entry) => entry.id === attendee.id && entry.checkedInAt === null,
      ),
    )
    const arriving = pick(context.random, outside)
    if (!arriving) {
      return 'skipped'
    }

    return await send(context, entrance, {
      method: 'PUT',
      url: `/api/admin/attendance/${String(arriving.id)}`,
      body: { paid: true, checkedIn: true },
    })
  },
}

export default checkIn
