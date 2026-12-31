import type { MySql2Database } from 'drizzle-orm/mysql2'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'

// The users of the running shifts get the request, never the asker (a request without a user has none to leave out). A ticket without anyone on duty (no shift running,
// only unassigned shifts, or only the asker on duty) notifies nobody; it still shows in the queue and on the big screen.
const findHelpDeskRecipients = async (
  db: MySql2Database,
  now: Date,
  askerId: number | null,
): Promise<number[]> => {
  const { running } = await new DutyShiftsRepository(db).findRunningAndNext(now)
  const onDuty = new Set<number>()
  for (const shift of running) {
    if (shift.userId !== null && shift.userId !== askerId) {
      onDuty.add(shift.userId)
    }
  }
  return [...onDuty]
}

export default findHelpDeskRecipients
