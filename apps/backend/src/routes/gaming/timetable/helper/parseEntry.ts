import type { FastifyInstance } from 'fastify'
import type { CreateTimetableBodySchema } from '@repo/shared/src/api/gaming/timetable/createTimetable.schema'
import type { TimetableTableNew } from '../../../../db/schema/independent/timetable'

// An entry with no length, or one that ends before it starts, is a typo in the form; the timetable and its ICS
// export would show it with a negative length
const parseEntry = (
  fastify: FastifyInstance,
  body: CreateTimetableBodySchema,
  origin: string,
): TimetableTableNew => {
  const start = new Date(body.start)
  const end = new Date(body.end)
  if (end <= start) {
    throw fastify.customErrors.timetableEntryInvalid({ origin })
  }

  return { ...body, start, end }
}

export default parseEntry
