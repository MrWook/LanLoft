import type { FastifyInstance } from 'fastify'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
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
  keptUserId: number | null = null,
): Promise<DutyShiftFields> => {
  const start = new Date(body.start)
  const end = new Date(body.end)
  if (end <= start) {
    throw fastify.customErrors.dutyShiftInvalid({ origin })
  }

  // an unknown user would fail on the foreign key and answer 500, and one who is not active can't do the shift but
  // would still show on the big screen. An edit that keeps the holder it loaded keeps them whatever their status, as
  // the dialog offers a holder who was blocked since; the update refuses it once the holder changed meanwhile.
  if (body.userId !== null && body.userId !== keptUserId) {
    const user = await new UsersRepository(fastify.db).findById(body.userId)
    if (user?.status !== UserStatus.ACTIVE) {
      throw fastify.customErrors.userNotFound({ origin })
    }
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
