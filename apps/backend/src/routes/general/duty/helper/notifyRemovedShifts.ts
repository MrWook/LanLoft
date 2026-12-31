import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import SettingsRepository, {
  DEFAULT_TIME_ZONE,
} from '../../../../db/repository/Settings'
import { NotificationKey } from '../../../../services/notifications/messages'
import formatTime from '../../../../services/notifications/formatTime'

// Tells the holders that their shift was removed, except the one who removed it. It never throws: the shifts are gone
// already, so a failed notification is only logged.
const notifyRemovedShifts = async (
  fastify: FastifyInstance,
  log: FastifyBaseLogger,
  shifts: readonly { title: string; start: Date; userId: number | null }[],
  removerId: number,
): Promise<void> => {
  const held = shifts.filter((shift) => shift.userId !== null)
  if (held.length === 0) {
    return
  }

  try {
    const timeZone =
      (await new SettingsRepository(fastify.db).findValue('timeZone')) ??
      DEFAULT_TIME_ZONE
    for (const shift of held) {
      await fastify.notifier.notify(
        [shift.userId],
        NotificationKey.DUTY_SHIFT_REMOVED,
        { title: shift.title, time: formatTime(shift.start, timeZone) },
        removerId,
      )
    }
  } catch (error) {
    log.error({ err: error }, 'Notifying about the removed duty shifts failed')
  }
}

export default notifyRemovedShifts
