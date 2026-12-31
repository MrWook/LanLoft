import type { MySql2Database } from 'drizzle-orm/mysql2'
import { ADMIN_PERMISSION_GROUP_NAME } from '@repo/shared/src/api/admin/permissionGroups/permissionGroupFields.schema'
import DutyShiftsRepository from '../../../../db/repository/DutyShifts'
import UsersRepository from '../../../../db/repository/Users'

// The users of the running shifts get the request. Without one (no shift running, only unassigned shifts, or only the
// asker on duty) the active admins do, so a ticket never goes unheard. The asker never gets their own request.
const findHelpDeskRecipients = async (
  db: MySql2Database,
  now: Date,
  askerId: number,
): Promise<number[]> => {
  const { running } = await new DutyShiftsRepository(db).findRunningAndNext(now)
  const onDuty = new Set<number>()
  for (const shift of running) {
    if (shift.userId !== null && shift.userId !== askerId) {
      onDuty.add(shift.userId)
    }
  }
  if (onDuty.size > 0) {
    return [...onDuty]
  }

  const admins = await new UsersRepository(db).findActiveIdsByGroupName(
    ADMIN_PERMISSION_GROUP_NAME,
  )
  return admins.filter((id) => id !== askerId)
}

export default findHelpDeskRecipients
