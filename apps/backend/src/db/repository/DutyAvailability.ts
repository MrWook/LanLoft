import type { MySql2Database } from 'drizzle-orm/mysql2'
import { asc, eq, inArray } from 'drizzle-orm'
import type {
  AllDutyAvailability,
  DutyAvailabilityRange,
  OwnDutyAvailability,
} from '@repo/shared/src/api/general/duty/dutyAvailability.schema'
import dutyAvailabilitiesTable from '../schema/dutyAvailabilities'
import dutyPreferencesTable from '../schema/dutyPreferences'
import usersTable from '../schema/users'
import PermissionsRepository from './Permissions'

// The permission that makes a user a helper of the duty rota
const DUTY_LIST_PERMISSION = 'dutyList'

const toRange = (row: {
  start: Date
  end: Date
  note: string | null
}): DutyAvailabilityRange => ({
  start: row.start.toISOString(),
  end: row.end.toISOString(),
  note: row.note,
})

class DutyAvailabilityRepository {
  constructor(protected db: MySql2Database) {}

  async findOwn(userId: number): Promise<OwnDutyAvailability> {
    const ranges = await this.db
      .select({
        start: dutyAvailabilitiesTable.start,
        end: dutyAvailabilitiesTable.end,
        note: dutyAvailabilitiesTable.note,
      })
      .from(dutyAvailabilitiesTable)
      .where(eq(dutyAvailabilitiesTable.userId, userId))
      .orderBy(
        asc(dutyAvailabilitiesTable.start),
        asc(dutyAvailabilitiesTable.id),
      )
      .execute()
    const preferences = await this.db
      .select({ text: dutyPreferencesTable.text })
      .from(dutyPreferencesTable)
      .where(eq(dutyPreferencesTable.userId, userId))
      .limit(1)
      .execute()
    return {
      ranges: ranges.map(toRange),
      preferences: preferences.at(0)?.text ?? '',
    }
  }

  // The save is the whole state of the user, so a range that is no longer sent is gone. The ranges are validated by the
  // caller. A user who was deleted meanwhile fails on the foreign key.
  async replace(
    userId: number,
    ranges: readonly DutyAvailabilityRange[],
    preferences: string,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      // Two saves of one user run one after the other: the second would else insert the preferences' key twice
      await tx
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(eq(usersTable.id, userId))
        .for('update')
        .execute()
      await tx
        .delete(dutyAvailabilitiesTable)
        .where(eq(dutyAvailabilitiesTable.userId, userId))
        .execute()
      await tx
        .delete(dutyPreferencesTable)
        .where(eq(dutyPreferencesTable.userId, userId))
        .execute()
      if (ranges.length > 0) {
        await tx
          .insert(dutyAvailabilitiesTable)
          .values(
            ranges.map((range) => ({
              userId,
              start: new Date(range.start),
              end: new Date(range.end),
              note: range.note,
            })),
          )
          .execute()
      }
      if (preferences !== '') {
        await tx
          .insert(dutyPreferencesTable)
          .values({ userId, text: preferences })
          .execute()
      }
    })
  }

  // Only active users who hold dutyList, as someone who left the group or was blocked is no helper any
  // more, and only those with a range or a text, sorted by their name.
  async findAll(): Promise<AllDutyAvailability> {
    // The same holders as everywhere else: the group's rows, the attendee group's and a super user
    const holderIds = await new PermissionsRepository(
      this.db,
    ).findActiveHolderIds(DUTY_LIST_PERMISSION)
    if (holderIds.length === 0) {
      return []
    }
    const users = await this.db
      .select({
        id: usersTable.id,
        username: usersTable.username,
        nickname: usersTable.nickname,
      })
      .from(usersTable)
      .where(inArray(usersTable.id, holderIds))
      .execute()
    if (users.length === 0) {
      return []
    }
    const userIds = users.map((user) => user.id)
    const ranges = await this.db
      .select({
        userId: dutyAvailabilitiesTable.userId,
        start: dutyAvailabilitiesTable.start,
        end: dutyAvailabilitiesTable.end,
        note: dutyAvailabilitiesTable.note,
      })
      .from(dutyAvailabilitiesTable)
      .where(inArray(dutyAvailabilitiesTable.userId, userIds))
      .orderBy(
        asc(dutyAvailabilitiesTable.start),
        asc(dutyAvailabilitiesTable.id),
      )
      .execute()
    const preferences = await this.db
      .select({
        userId: dutyPreferencesTable.userId,
        text: dutyPreferencesTable.text,
      })
      .from(dutyPreferencesTable)
      .where(inArray(dutyPreferencesTable.userId, userIds))
      .execute()

    const rangesOf = new Map<number, DutyAvailabilityRange[]>()
    for (const row of ranges) {
      const own = rangesOf.get(row.userId) ?? []
      own.push(toRange(row))
      rangesOf.set(row.userId, own)
    }
    const textOf = new Map(preferences.map((row) => [row.userId, row.text]))

    return users
      .map((user) => ({
        userId: user.id,
        displayName: user.nickname ?? user.username,
        ranges: rangesOf.get(user.id) ?? [],
        preferences: textOf.get(user.id) ?? '',
      }))
      .filter((entry) => entry.ranges.length > 0 || entry.preferences !== '')
      .sort(
        (a, b) =>
          a.displayName.localeCompare(b.displayName) || a.userId - b.userId,
      )
  }
}

export default DutyAvailabilityRepository
