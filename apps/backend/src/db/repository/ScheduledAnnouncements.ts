import type { MySql2Database } from 'drizzle-orm/mysql2'
import { alias } from 'drizzle-orm/mysql-core'
import {
  and,
  asc,
  between,
  eq,
  inArray,
  isNotNull,
  isNull,
  lte,
  sql,
  type SQL,
} from 'drizzle-orm'
import {
  AnnouncementTargetKind,
  type AnnouncementTarget,
} from '@repo/shared/src/api/general/announcements/announcementTargets.schema'
import { SeatingElementKind } from '@repo/shared/src/api/general/seating/seatingTypes'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import scheduledAnnouncementsTable, {
  scheduledAnnouncementTargetsTable,
} from '../schema/scheduledAnnouncements'
import usersTable from '../schema/users'
import permissionGroupsTable from '../schema/permissionGroups'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import seatingPlansTable from '../schema/seating/seatingPlans'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import gamesTable from '../schema/independent/games'
import etiGameSessionsTable from '../schema/independent/etiGameSessions'
import etiPlayersTable from '../schema/independent/etiPlayers'
import etiPlayerLinksTable from '../schema/independent/etiPlayerLinks'
import { elementTargetName } from '../../services/announcements/seatRangeName'
import lockUnchangedScheduledAnnouncement, {
  settleScheduledAnnouncement,
  type ScheduledAnnouncementClaim,
} from './lockScheduledAnnouncement'

export interface DueScheduledAnnouncement {
  id: number
  message: string
  takeoverSeconds: number | null
  targets: AnnouncementTarget[]
  // null once the user who scheduled it is deleted
  createdBy: number | null
  // null for an entry that is sent once
  repeat?: {
    everyHours: number
    until: Date | null
    sendAt: Date
    // the time the repeats derive from (see the column `repeatAnchorAt`)
    anchorAt: Date
  } | null
}

// A due entry with the time it was due at, which tells the scheduler how late it is
export type DueScheduledEntry = DueScheduledAnnouncement & { sendAt: Date }

export interface PendingScheduledAnnouncement {
  id: number
  message: string
  sendAt: Date
  takeoverSeconds: number | null
  repeatEveryHours: number | null
  repeatUntil: Date | null
  // when the scheduler found it too late to go out, null while it waits
  missedAt: Date | null
  createdBy: string | null
  // whether the entry has targets at all, which tells everyone from targets that are all gone
  isTargeted: boolean
  targets: { kind: AnnouncementTargetKind; id: number; name: string }[]
}

const idsOfKind = (
  targets: AnnouncementTarget[],
  kind: AnnouncementTargetKind,
) => targets.filter((target) => target.kind === kind).map((target) => target.id)

const toDue = (entry: {
  id: number
  message: string
  takeoverSeconds: number | null
  sendAt: Date
  repeatEveryHours: number | null
  repeatUntil: Date | null
  repeatAnchorAt: Date | null
  createdBy: number | null
}) => ({
  id: entry.id,
  message: entry.message,
  takeoverSeconds: entry.takeoverSeconds,
  createdBy: entry.createdBy,
  repeat:
    entry.repeatEveryHours === null
      ? null
      : {
          everyHours: entry.repeatEveryHours,
          until: entry.repeatUntil,
          sendAt: entry.sendAt,
          // an entry without one repeats from its own time
          anchorAt: entry.repeatAnchorAt ?? entry.sendAt,
        },
})

// One row per element and seat label (a seat-less element has one without label), as named options, by name.
const nameElements = (
  rows: readonly { id: number; label: string; seatLabel: string | null }[],
) => {
  const elements = new Map<number, { label: string; seatLabels: string[] }>()
  for (const row of rows) {
    const element = elements.get(row.id) ?? {
      label: row.label,
      seatLabels: [],
    }
    if (row.seatLabel !== null) {
      element.seatLabels.push(row.seatLabel)
    }
    elements.set(row.id, element)
  }
  return [...elements.entries()]
    .map(([id, { label, seatLabels }]) => ({
      id,
      name: elementTargetName({ id, label }, seatLabels),
    }))
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, undefined, { numeric: true }) ||
        a.id - b.id,
    )
}

class ScheduledAnnouncementsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async create(
    entry: {
      message: string
      sendAt: Date
      takeoverSeconds?: number
      repeatEveryHours?: number
      repeatUntil?: Date
      repeatAnchorAt?: Date
      createdAt: Date
      createdBy: number
    },
    targets: AnnouncementTarget[],
  ): Promise<{ id: number }> {
    return await this.db.transaction(async (transaction) => {
      const [created] = await transaction
        .insert(scheduledAnnouncementsTable)
        .values(entry)
        .$returningId()
      if (targets.length > 0) {
        await transaction
          .insert(scheduledAnnouncementTargetsTable)
          .values(
            targets.map((target) => ({
              scheduledAnnouncementId: created.id,
              kind: target.kind,
              targetId: target.id,
            })),
          )
          .execute()
      }
      return created
    })
  }

  // Replaces the message, the time, the repeat and the targets in one go, so the scheduler never sees the new message
  // with the old targets. `expectedSendAt` is the time the edit form was loaded with: a repeating entry that the
  // scheduler sent and moved on since (or one another admin gave a new time) is `moved`, as writing the form's old time
  // back would send that slot again. `notFound` when the entry is gone, as it was sent or deleted meanwhile.
  async update(
    id: number,
    entry: {
      message: string
      sendAt: Date
      takeoverSeconds: number | null
      repeatEveryHours?: number | null
      repeatUntil?: Date | null
      repeatAnchorAt?: Date | null
    },
    targets: readonly AnnouncementTarget[],
    expectedSendAt: Date,
  ): Promise<'updated' | 'notFound' | 'moved'> {
    return await this.db.transaction(async (transaction) => {
      const rows = await transaction
        .select({
          id: scheduledAnnouncementsTable.id,
          sendAt: scheduledAnnouncementsTable.sendAt,
        })
        .from(scheduledAnnouncementsTable)
        .where(eq(scheduledAnnouncementsTable.id, id))
        .for('update')
        .execute()
      const stored = rows.at(0)
      if (!stored) {
        return 'notFound'
      }
      if (stored.sendAt.getTime() !== expectedSendAt.getTime()) {
        return 'moved'
      }
      // A new time or message makes a missed entry wait again; one whose time is still past goes out at the next run.
      await transaction
        .update(scheduledAnnouncementsTable)
        .set({ ...entry, missedAt: null })
        .where(eq(scheduledAnnouncementsTable.id, id))
        .execute()
      await transaction
        .delete(scheduledAnnouncementTargetsTable)
        .where(
          eq(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, id),
        )
        .execute()
      if (targets.length > 0) {
        await transaction
          .insert(scheduledAnnouncementTargetsTable)
          .values(
            targets.map((target) => ({
              scheduledAnnouncementId: id,
              kind: target.kind,
              targetId: target.id,
            })),
          )
          .execute()
      }
      return 'updated'
    })
  }

  // One entry with its targets, for a route that sends it before its time; null when it is gone.
  async findById(id: number): Promise<DueScheduledAnnouncement | null> {
    const entries = await this.db
      .select({
        id: scheduledAnnouncementsTable.id,
        message: scheduledAnnouncementsTable.message,
        takeoverSeconds: scheduledAnnouncementsTable.takeoverSeconds,
        sendAt: scheduledAnnouncementsTable.sendAt,
        repeatEveryHours: scheduledAnnouncementsTable.repeatEveryHours,
        repeatUntil: scheduledAnnouncementsTable.repeatUntil,
        repeatAnchorAt: scheduledAnnouncementsTable.repeatAnchorAt,
        createdBy: scheduledAnnouncementsTable.createdBy,
      })
      .from(scheduledAnnouncementsTable)
      .where(eq(scheduledAnnouncementsTable.id, id))
      .execute()
    const entry = entries.at(0)
    if (!entry) {
      return null
    }
    const targets = await this.findTargets([id])
    return {
      ...toDue(entry),
      targets: (targets.get(id) ?? []).map(({ kind, id: targetId }) => ({
        kind,
        id: targetId,
      })),
    }
  }

  // The entries whose time has come, the longest waiting first.
  async findDue(now: Date): Promise<DueScheduledEntry[]> {
    const entries = await this.db
      .select({
        id: scheduledAnnouncementsTable.id,
        message: scheduledAnnouncementsTable.message,
        takeoverSeconds: scheduledAnnouncementsTable.takeoverSeconds,
        sendAt: scheduledAnnouncementsTable.sendAt,
        repeatEveryHours: scheduledAnnouncementsTable.repeatEveryHours,
        repeatUntil: scheduledAnnouncementsTable.repeatUntil,
        repeatAnchorAt: scheduledAnnouncementsTable.repeatAnchorAt,
        createdBy: scheduledAnnouncementsTable.createdBy,
      })
      .from(scheduledAnnouncementsTable)
      // a missed entry waits for the orga, not for the scheduler
      .where(
        and(
          lte(scheduledAnnouncementsTable.sendAt, now),
          isNull(scheduledAnnouncementsTable.missedAt),
        ),
      )
      .orderBy(
        asc(scheduledAnnouncementsTable.sendAt),
        asc(scheduledAnnouncementsTable.id),
      )
      .execute()
    const targets = await this.findTargets(entries.map(({ id }) => id))
    return entries.map((entry) => ({
      ...toDue(entry),
      sendAt: entry.sendAt,
      targets: (targets.get(entry.id) ?? []).map(({ kind, id }) => ({
        kind,
        id,
      })),
    }))
  }

  // The waiting entries, the soonest first, with the names of their targets. A target whose row is gone is left out.
  async findPending(): Promise<PendingScheduledAnnouncement[]> {
    const entries = await this.db
      .select({
        id: scheduledAnnouncementsTable.id,
        message: scheduledAnnouncementsTable.message,
        sendAt: scheduledAnnouncementsTable.sendAt,
        takeoverSeconds: scheduledAnnouncementsTable.takeoverSeconds,
        repeatEveryHours: scheduledAnnouncementsTable.repeatEveryHours,
        repeatUntil: scheduledAnnouncementsTable.repeatUntil,
        missedAt: scheduledAnnouncementsTable.missedAt,
        createdBy: usersTable.username,
      })
      .from(scheduledAnnouncementsTable)
      .leftJoin(
        usersTable,
        eq(usersTable.id, scheduledAnnouncementsTable.createdBy),
      )
      .orderBy(
        asc(scheduledAnnouncementsTable.sendAt),
        asc(scheduledAnnouncementsTable.id),
      )
      .execute()
    const targets = await this.findTargets(entries.map(({ id }) => id))
    return entries.map((entry) => ({
      ...entry,
      isTargeted: (targets.get(entry.id) ?? []).length > 0,
      targets: (targets.get(entry.id) ?? []).flatMap((target) =>
        target.name === null
          ? []
          : [{ kind: target.kind, id: target.id, name: target.name }],
      ),
    }))
  }

  async remove(id: number): Promise<boolean> {
    const result = await this.db
      .delete(scheduledAnnouncementsTable)
      .where(eq(scheduledAnnouncementsTable.id, id))
      .execute()
    return result[0].affectedRows > 0
  }

  // Deletes the entry, or moves a repeating one to its next time, only when it is still what the caller read (see
  // `lockUnchangedScheduledAnnouncement`), so an edit saved meanwhile is not lost. False when it was gone, changed or
  // not due.
  async settleUnchanged(claim: ScheduledAnnouncementClaim): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const isUnchanged = await lockUnchangedScheduledAnnouncement(
        transaction,
        claim,
      )
      if (!isUnchanged) {
        return false
      }
      return await settleScheduledAnnouncement(transaction, claim)
    })
  }

  // Keeps an entry the scheduler found too late as missed at `missedAt`, or moves a repeating one with a next time
  // there, only when it is still what the caller read, like `settleUnchanged`. False when it was gone, changed or not
  // due.
  async skipUnchanged(
    claim: ScheduledAnnouncementClaim,
    missedAt: Date,
  ): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      const isUnchanged = await lockUnchangedScheduledAnnouncement(
        transaction,
        claim,
      )
      if (!isUnchanged) {
        return false
      }
      return await settleScheduledAnnouncement(transaction, claim, missedAt)
    })
  }

  // The active users the targets name now, sorted and without duplicates: the members of the teams of a tournament,
  // the users of a group, the occupants of the seats of a plan, of a table or of the tables in an area, the users
  // playing a game and the picked users. A target whose row is gone adds nobody, and a blocked or registered user is
  // left out whatever named them, as a public announcement reaches only the active users too.
  async resolveRecipients(targets: AnnouncementTarget[]): Promise<number[]> {
    const recipients = new Set<number>()

    const userIds = idsOfKind(targets, AnnouncementTargetKind.USER)
    if (userIds.length > 0) {
      const rows = await this.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(inArray(usersTable.id, userIds))
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    const tournamentIds = idsOfKind(targets, AnnouncementTargetKind.TOURNAMENT)
    if (tournamentIds.length > 0) {
      // A guest of a team has no user.
      const rows = await this.db
        .select({ id: tournamentTeamMembersTable.userId })
        .from(tournamentTeamMembersTable)
        .where(
          and(
            inArray(tournamentTeamMembersTable.tournamentId, tournamentIds),
            isNotNull(tournamentTeamMembersTable.userId),
          ),
        )
        .execute()
      rows.forEach(({ id }) => id !== null && recipients.add(id))
    }

    const groupIds = idsOfKind(targets, AnnouncementTargetKind.PERMISSION_GROUP)
    if (groupIds.length > 0) {
      const rows = await this.db
        .select({ id: usersTable.id })
        .from(usersTable)
        .where(inArray(usersTable.permissionGroupId, groupIds))
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    const planIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_PLAN)
    if (planIds.length > 0) {
      const rows = await this.db
        .select({ id: seatingOccupantsTable.userId })
        .from(seatingOccupantsTable)
        .innerJoin(
          seatingSeatsTable,
          eq(seatingSeatsTable.id, seatingOccupantsTable.seatId),
        )
        .innerJoin(
          seatingElementsTable,
          eq(seatingElementsTable.id, seatingSeatsTable.elementId),
        )
        .where(inArray(seatingElementsTable.planId, planIds))
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    const tableIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_TABLE)
    if (tableIds.length > 0) {
      const rows = await this.db
        .select({ id: seatingOccupantsTable.userId })
        .from(seatingOccupantsTable)
        .innerJoin(
          seatingSeatsTable,
          eq(seatingSeatsTable.id, seatingOccupantsTable.seatId),
        )
        .innerJoin(
          seatingElementsTable,
          eq(seatingElementsTable.id, seatingSeatsTable.elementId),
        )
        .where(
          and(
            inArray(seatingElementsTable.id, tableIds),
            eq(seatingElementsTable.kind, SeatingElementKind.TABLE),
          ),
        )
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    const areaIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_AREA)
    if (areaIds.length > 0) {
      // A footprint is stored rotated, so the test is a plain rectangle. Doubling both sides keeps the centre of a
      // table (x + widthCm / 2) free of a division.
      const area = alias(seatingElementsTable, 'area')
      const rows = await this.db
        .select({ id: seatingOccupantsTable.userId })
        .from(area)
        .innerJoin(
          seatingElementsTable,
          and(
            eq(seatingElementsTable.planId, area.planId),
            eq(seatingElementsTable.kind, SeatingElementKind.TABLE),
            between(
              sql`${seatingElementsTable.x} * 2 + ${seatingElementsTable.widthCm}`,
              sql`${area.x} * 2`,
              sql`(${area.x} + ${area.widthCm}) * 2`,
            ),
            between(
              sql`${seatingElementsTable.y} * 2 + ${seatingElementsTable.depthCm}`,
              sql`${area.y} * 2`,
              sql`(${area.y} + ${area.depthCm}) * 2`,
            ),
          ),
        )
        .innerJoin(
          seatingSeatsTable,
          eq(seatingSeatsTable.elementId, seatingElementsTable.id),
        )
        .innerJoin(
          seatingOccupantsTable,
          eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
        )
        .where(
          and(
            inArray(area.id, areaIds),
            eq(area.kind, SeatingElementKind.AREA),
          ),
        )
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    const gameIds = idsOfKind(targets, AnnouncementTargetKind.GAME)
    if (gameIds.length > 0) {
      // Whoever has an open session of the game now; a player without a link has no user, a game without an ETI id
      // matches no session.
      const rows = await this.db
        .select({ id: etiPlayerLinksTable.userId })
        .from(gamesTable)
        .innerJoin(
          etiGameSessionsTable,
          and(
            eq(etiGameSessionsTable.etiGameId, gamesTable.etiId),
            isNull(etiGameSessionsTable.endedAt),
          ),
        )
        .innerJoin(
          etiPlayersTable,
          eq(etiPlayersTable.id, etiGameSessionsTable.playerId),
        )
        .innerJoin(
          etiPlayerLinksTable,
          and(
            eq(etiPlayerLinksTable.source, etiPlayersTable.source),
            eq(etiPlayerLinksTable.sourceKey, etiPlayersTable.sourceKey),
          ),
        )
        .where(inArray(gamesTable.id, gameIds))
        .execute()
      rows.forEach(({ id }) => recipients.add(id))
    }

    if (recipients.size === 0) {
      return []
    }
    const active = await this.db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(
        and(
          inArray(usersTable.id, [...recipients]),
          eq(usersTable.status, UserStatus.ACTIVE),
        ),
      )
      .execute()
    return active.map(({ id }) => id).sort((a, b) => a - b)
  }

  // The targets whose row does not exist, for a route that refuses to schedule for them.
  async findMissingTargets(
    targets: AnnouncementTarget[],
  ): Promise<AnnouncementTarget[]> {
    const names = await this.findNames(targets)
    return targets.filter((target) => !names.has(`${target.kind}:${target.id}`))
  }

  // The tournaments, permission groups, seating plans, the tables and areas of the active plan and the games with an
  // ETI id an announcement can be aimed at, by name.
  async findTargetOptions(): Promise<{
    tournaments: { id: number; name: string }[]
    permissionGroups: { id: number; name: string }[]
    seatingPlans: { id: number; name: string }[]
    seatingTables: { id: number; name: string }[]
    seatingAreas: { id: number; name: string }[]
    games: { id: number; name: string }[]
  }> {
    const activePlanElements = inArray(
      seatingElementsTable.planId,
      this.db
        .select({ id: seatingPlansTable.id })
        .from(seatingPlansTable)
        .where(eq(seatingPlansTable.isActive, true)),
    )
    const [
      tournaments,
      permissionGroups,
      seatingPlans,
      seatingTables,
      seatingAreas,
      games,
    ] = await Promise.all([
      this.db
        .select({ id: tournamentsTable.id, name: tournamentsTable.name })
        .from(tournamentsTable)
        .orderBy(asc(tournamentsTable.name), asc(tournamentsTable.id))
        .execute(),
      this.db
        .select({
          id: permissionGroupsTable.id,
          name: permissionGroupsTable.name,
        })
        .from(permissionGroupsTable)
        .orderBy(asc(permissionGroupsTable.name), asc(permissionGroupsTable.id))
        .execute(),
      this.db
        .select({ id: seatingPlansTable.id, name: seatingPlansTable.name })
        .from(seatingPlansTable)
        .orderBy(asc(seatingPlansTable.name), asc(seatingPlansTable.id))
        .execute(),
      this.findTableNames(activePlanElements),
      this.findAreaNames(activePlanElements),
      // A game without an ETI id could never reach anybody.
      this.findGameNames(isNotNull(gamesTable.etiId)),
    ])
    return {
      tournaments,
      permissionGroups,
      seatingPlans,
      seatingTables,
      seatingAreas,
      games,
    }
  }

  private async findTargets(ids: number[]) {
    const byEntry = new Map<
      number,
      { kind: AnnouncementTargetKind; id: number; name: string | null }[]
    >()
    if (ids.length === 0) {
      return byEntry
    }

    const rows = await this.db
      .select()
      .from(scheduledAnnouncementTargetsTable)
      .where(
        inArray(scheduledAnnouncementTargetsTable.scheduledAnnouncementId, ids),
      )
      .orderBy(
        asc(scheduledAnnouncementTargetsTable.kind),
        asc(scheduledAnnouncementTargetsTable.targetId),
      )
      .execute()
    const names = await this.findNames(
      rows.map((row) => ({ kind: row.kind, id: row.targetId })),
    )
    for (const row of rows) {
      const list = byEntry.get(row.scheduledAnnouncementId) ?? []
      list.push({
        kind: row.kind,
        id: row.targetId,
        name: names.get(`${row.kind}:${row.targetId}`) ?? null,
      })
      byEntry.set(row.scheduledAnnouncementId, list)
    }
    return byEntry
  }

  // The names of the rows the targets point at, by `kind:id`; a row that is gone has none.
  private async findNames(
    targets: AnnouncementTarget[],
  ): Promise<Map<string, string>> {
    const names = new Map<string, string>()
    const lookups: {
      kind: AnnouncementTargetKind
      rows: Promise<{ id: number; name: string }[]>
    }[] = []

    const userIds = idsOfKind(targets, AnnouncementTargetKind.USER)
    if (userIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.USER,
        rows: this.db
          .select({ id: usersTable.id, name: usersTable.username })
          .from(usersTable)
          .where(inArray(usersTable.id, userIds))
          .execute(),
      })
    }
    const tournamentIds = idsOfKind(targets, AnnouncementTargetKind.TOURNAMENT)
    if (tournamentIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.TOURNAMENT,
        rows: this.db
          .select({ id: tournamentsTable.id, name: tournamentsTable.name })
          .from(tournamentsTable)
          .where(inArray(tournamentsTable.id, tournamentIds))
          .execute(),
      })
    }
    const groupIds = idsOfKind(targets, AnnouncementTargetKind.PERMISSION_GROUP)
    if (groupIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.PERMISSION_GROUP,
        rows: this.db
          .select({
            id: permissionGroupsTable.id,
            name: permissionGroupsTable.name,
          })
          .from(permissionGroupsTable)
          .where(inArray(permissionGroupsTable.id, groupIds))
          .execute(),
      })
    }
    const planIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_PLAN)
    if (planIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.SEATING_PLAN,
        rows: this.db
          .select({ id: seatingPlansTable.id, name: seatingPlansTable.name })
          .from(seatingPlansTable)
          .where(inArray(seatingPlansTable.id, planIds))
          .execute(),
      })
    }
    const tableIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_TABLE)
    if (tableIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.SEATING_TABLE,
        rows: this.findTableNames(inArray(seatingElementsTable.id, tableIds)),
      })
    }
    const areaIds = idsOfKind(targets, AnnouncementTargetKind.SEATING_AREA)
    if (areaIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.SEATING_AREA,
        rows: this.findAreaNames(inArray(seatingElementsTable.id, areaIds)),
      })
    }
    const gameIds = idsOfKind(targets, AnnouncementTargetKind.GAME)
    if (gameIds.length > 0) {
      lookups.push({
        kind: AnnouncementTargetKind.GAME,
        rows: this.findGameNames(inArray(gamesTable.id, gameIds)),
      })
    }

    // Awaited together, as the lookups are already running: one that fails while an earlier one is still pending
    // would otherwise be an unhandled rejection.
    const found = await Promise.all(lookups.map(({ rows }) => rows))
    for (const [index, { kind }] of lookups.entries()) {
      for (const row of found[index]) {
        names.set(`${kind}:${row.id}`, row.name)
      }
    }
    return names
  }

  private async findGameNames(
    condition: SQL | undefined,
  ): Promise<{ id: number; name: string }[]> {
    return await this.db
      .select({ id: gamesTable.id, name: gamesTable.name })
      .from(gamesTable)
      .where(condition)
      .orderBy(asc(gamesTable.name), asc(gamesTable.id))
      .execute()
  }

  // The tables the condition (on `seatingElements`) picks, named by their label or their seats.
  private async findTableNames(
    condition: SQL | undefined,
  ): Promise<{ id: number; name: string }[]> {
    const rows = await this.db
      .select({
        id: seatingElementsTable.id,
        label: seatingElementsTable.label,
        seatLabel: seatingSeatsTable.label,
      })
      .from(seatingElementsTable)
      .leftJoin(
        seatingSeatsTable,
        eq(seatingSeatsTable.elementId, seatingElementsTable.id),
      )
      .where(
        and(eq(seatingElementsTable.kind, SeatingElementKind.TABLE), condition),
      )
      .execute()
    return nameElements(rows)
  }

  // The areas the condition (on `seatingElements`) picks, named by their label or by the seats of the tables whose
  // centre lies inside, the rule `resolveRecipients` reaches them by.
  private async findAreaNames(
    condition: SQL | undefined,
  ): Promise<{ id: number; name: string }[]> {
    const table = alias(seatingElementsTable, 'tableInArea')
    const rows = await this.db
      .select({
        id: seatingElementsTable.id,
        label: seatingElementsTable.label,
        seatLabel: seatingSeatsTable.label,
      })
      .from(seatingElementsTable)
      .leftJoin(
        table,
        and(
          eq(table.planId, seatingElementsTable.planId),
          eq(table.kind, SeatingElementKind.TABLE),
          between(
            sql`${table.x} * 2 + ${table.widthCm}`,
            sql`${seatingElementsTable.x} * 2`,
            sql`(${seatingElementsTable.x} + ${seatingElementsTable.widthCm}) * 2`,
          ),
          between(
            sql`${table.y} * 2 + ${table.depthCm}`,
            sql`${seatingElementsTable.y} * 2`,
            sql`(${seatingElementsTable.y} + ${seatingElementsTable.depthCm}) * 2`,
          ),
        ),
      )
      .leftJoin(seatingSeatsTable, eq(seatingSeatsTable.elementId, table.id))
      .where(
        and(eq(seatingElementsTable.kind, SeatingElementKind.AREA), condition),
      )
      .execute()
    return nameElements(rows)
  }
}

export default ScheduledAnnouncementsRepository
