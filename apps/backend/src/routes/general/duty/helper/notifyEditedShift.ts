import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import type {
  DutyShiftFields,
  ShiftBeforeUpdate,
} from '../../../../db/repository/DutyShifts'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../../db/repository/Settings'
import { NotificationKey } from '../../../../services/notifications/messages'
import shiftParams from './shiftParams'

interface Notice {
  userId: number
  key: NotificationKey
  shift: { title: string; start: Date; end: Date }
}

// Who learns of an edit: a holder who loses the shift (with the shift as they knew it), a new holder, and a holder who
// keeps it while its times move. A new title alone is no news, the roster shows it.
const noticesOf = (
  previous: ShiftBeforeUpdate,
  fields: Pick<DutyShiftFields, 'userId' | 'title' | 'start' | 'end'>,
): Notice[] => {
  if (previous.userId === fields.userId) {
    const isMoved =
      previous.start.getTime() !== fields.start.getTime() ||
      previous.end.getTime() !== fields.end.getTime()
    return isMoved && fields.userId !== null
      ? [
          {
            userId: fields.userId,
            key: NotificationKey.DUTY_SHIFT_MOVED,
            shift: fields,
          },
        ]
      : []
  }
  const notices: Notice[] = []
  if (previous.userId !== null) {
    notices.push({
      userId: previous.userId,
      key: NotificationKey.DUTY_SHIFT_UNASSIGNED,
      shift: previous,
    })
  }
  if (fields.userId !== null) {
    notices.push({
      userId: fields.userId,
      key: NotificationKey.DUTY_SHIFT_ASSIGNED,
      shift: fields,
    })
  }
  return notices
}

// Tells the holders what an edit changed for them, never the one who edited. It never throws: the edit is stored
// already, so a failed notification is only logged.
const notifyEditedShift = async (
  fastify: FastifyInstance,
  log: FastifyBaseLogger,
  previous: ShiftBeforeUpdate,
  fields: Pick<DutyShiftFields, 'userId' | 'title' | 'start' | 'end'>,
  editorId: number,
): Promise<void> => {
  const notices = noticesOf(previous, fields)
  if (notices.length === 0) {
    return
  }

  let timeZone = DEFAULT_TIME_ZONE
  try {
    timeZone =
      (await new SettingsRepository(fastify.db).findValue('timeZone')) ??
      DEFAULT_TIME_ZONE
  } catch (error) {
    log.error(
      { err: error },
      'Reading the time zone for the edited duty shift failed',
    )
  }

  // Each holder has a try of their own, so one failing notification does not skip the other.
  for (const notice of notices) {
    try {
      await fastify.notifier.notify(
        [notice.userId],
        notice.key,
        shiftParams(notice.shift, timeZone),
        editorId,
      )
    } catch (error) {
      log.error({ err: error }, 'Notifying about the edited duty shift failed')
    }
  }
}

export default notifyEditedShift
