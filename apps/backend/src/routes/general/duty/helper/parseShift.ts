import type { FastifyInstance } from 'fastify'
import type { CreateDutyShiftBodySchema } from '@repo/shared/src/api/general/duty/createDutyShift.schema'
import UsersRepository from '../../../../db/repository/Users'
import type { DutyShiftFields } from '../../../../db/repository/DutyShifts'

// The form sends an empty note for a shift without one
const emptyToNull = (text: string): string | null => {
  const trimmed = text.trim()
  return trimmed === '' ? null : trimmed
}

// A shift with no length, or one that ends before it starts, is a typo in the form, not a rota entry
const parseShift = async (
  fastify: FastifyInstance,
  body: CreateDutyShiftBodySchema,
  origin: string,
): Promise<DutyShiftFields> => {
  const start = new Date(body.start)
  const end = new Date(body.end)
  if (end <= start) {
    throw fastify.customErrors.dutyShiftInvalid({ origin })
  }

  // an unknown user would fail on the foreign key and answer 500
  if (
    body.userId !== null &&
    !(await new UsersRepository(fastify.db).findById(body.userId))
  ) {
    throw fastify.customErrors.userNotFound({ origin })
  }

  return {
    title: body.title.trim(),
    userId: body.userId,
    start,
    end,
    note: emptyToNull(body.note),
  }
}

export default parseShift
