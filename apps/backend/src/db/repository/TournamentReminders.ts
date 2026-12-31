import type { MySql2Database } from 'drizzle-orm/mysql2'
import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  notInArray,
} from 'drizzle-orm'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import tournamentRemindersTable from '../schema/tournamentReminders'
import { tournamentsTable } from '../schema/tournament/tournaments'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import isMissingReference from '../isMissingReference'
import { isNotDraft } from './Tournament'

const TOURNAMENT_REFERENCE =
  'tournamentReminders_tournamentId_tournaments_id_fkey'
const USER_REFERENCE = 'tournamentReminders_userId_users_id_fkey'

export interface DueTournamentReminder {
  tournamentId: number
  title: string
  start: Date
  userIds: number[]
}

class TournamentRemindersRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // Answers false when the tournament was deleted after the route read it, whose foreign key error would else answer
  // 500. A row that is set again keeps its sentForStart, so the reminder doesn't fire twice for one start.
  async set(tournamentId: number, userId: number): Promise<boolean> {
    try {
      await this.db
        .insert(tournamentRemindersTable)
        .values({ tournamentId, userId, isImplicit: false })
        .onDuplicateKeyUpdate({ set: { isImplicit: false } })
    } catch (error) {
      if (isMissingReference(error, TOURNAMENT_REFERENCE)) {
        return false
      }
      throw error
    }
    return true
  }

  // A reminder that was sent already stays as an implicit row, so a team member who turns it off and on again, or
  // stays in the team, isn't reminded a second time for the same start.
  async remove(tournamentId: number, userId: number): Promise<void> {
    const isOfUser = and(
      eq(tournamentRemindersTable.tournamentId, tournamentId),
      eq(tournamentRemindersTable.userId, userId),
    )
    await this.db
      .delete(tournamentRemindersTable)
      .where(and(isOfUser, isNull(tournamentRemindersTable.sentForStart)))
    await this.db
      .update(tournamentRemindersTable)
      .set({ isImplicit: true })
      .where(isOfUser)
  }

  // The tournaments the user set a reminder for, without the rows the reminder wrote for a team member
  async findForUser(userId: number): Promise<number[]> {
    const rows = await this.db
      .select({ tournamentId: tournamentRemindersTable.tournamentId })
      .from(tournamentRemindersTable)
      .where(
        and(
          eq(tournamentRemindersTable.userId, userId),
          eq(tournamentRemindersTable.isImplicit, false),
        ),
      )
      .execute()
    return rows.map((row) => row.tournamentId)
  }

  // The tournaments, drafts aside, that start within the lead time and are not over the start yet, each with the users
  // who set a reminder and the members of its teams, without those already reminded of this start. A team member hears
  // of the start without a reminder of their own, as they play in it. A tournament the organizers started early, or
  // even finished, is left out, as a "starts at" would come after the fact.
  async findDue(
    now: Date,
    leadMinutes: number,
  ): Promise<DueTournamentReminder[]> {
    const tournaments = await this.db
      .select({
        id: tournamentsTable.id,
        name: tournamentsTable.name,
        startsAt: tournamentsTable.startsAt,
      })
      .from(tournamentsTable)
      .where(
        and(
          isNotDraft(),
          notInArray(tournamentsTable.status, [
            TournamentStatus.RUNNING,
            TournamentStatus.DONE,
          ]),
          gt(tournamentsTable.startsAt, now),
          lte(
            tournamentsTable.startsAt,
            new Date(now.getTime() + leadMinutes * 60_000),
          ),
        ),
      )
      .execute()
    if (tournaments.length === 0) {
      return []
    }
    const tournamentIds = tournaments.map((tournament) => tournament.id)

    const reminders = await this.db
      .select()
      .from(tournamentRemindersTable)
      .where(inArray(tournamentRemindersTable.tournamentId, tournamentIds))
      .execute()
    const members = await this.db
      .select({
        tournamentId: tournamentTeamMembersTable.tournamentId,
        userId: tournamentTeamMembersTable.userId,
      })
      .from(tournamentTeamMembersTable)
      .where(
        and(
          inArray(tournamentTeamMembersTable.tournamentId, tournamentIds),
          isNotNull(tournamentTeamMembersTable.userId),
        ),
      )
      .execute()

    const due: DueTournamentReminder[] = []
    for (const tournament of tournaments) {
      const ownReminders = reminders.filter(
        (reminder) => reminder.tournamentId === tournament.id,
      )
      const remindedOfStart = new Set(
        ownReminders
          .filter(
            (reminder) =>
              reminder.sentForStart?.getTime() ===
              tournament.startsAt.getTime(),
          )
          .map((reminder) => reminder.userId),
      )
      const recipients = new Set<number>()
      for (const reminder of ownReminders) {
        if (!reminder.isImplicit) {
          recipients.add(reminder.userId)
        }
      }
      for (const member of members) {
        if (member.tournamentId === tournament.id && member.userId !== null) {
          recipients.add(member.userId)
        }
      }
      const userIds = [...recipients].filter(
        (userId) => !remindedOfStart.has(userId),
      )
      if (userIds.length > 0) {
        due.push({
          tournamentId: tournament.id,
          title: tournament.name,
          start: tournament.startsAt,
          userIds,
        })
      }
    }
    return due
  }

  // Stores the start as sentForStart of the notified users, writing an implicit row for a member who set no reminder,
  // so the next poll finds nothing due for them until the tournament moves. A tournament deleted in the meantime has
  // nothing left to remember, and a user deleted in the meantime is skipped.
  async markSent(
    tournamentId: number,
    start: Date,
    userIds: readonly number[],
  ): Promise<void> {
    if (userIds.length === 0) {
      return
    }
    try {
      await this.insertSent(tournamentId, start, userIds)
    } catch (error) {
      if (isMissingReference(error, TOURNAMENT_REFERENCE)) {
        return
      }
      if (!isMissingReference(error, USER_REFERENCE)) {
        throw error
      }
      for (const userId of userIds) {
        await this.markSentOne(tournamentId, start, userId)
      }
    }
  }

  private async markSentOne(tournamentId: number, start: Date, userId: number) {
    try {
      await this.insertSent(tournamentId, start, [userId])
    } catch (error) {
      if (
        isMissingReference(error, TOURNAMENT_REFERENCE) ||
        isMissingReference(error, USER_REFERENCE)
      ) {
        return
      }
      throw error
    }
  }

  private async insertSent(
    tournamentId: number,
    start: Date,
    userIds: readonly number[],
  ) {
    await this.db
      .insert(tournamentRemindersTable)
      .values(
        userIds.map((userId) => ({
          tournamentId,
          userId,
          sentForStart: start,
          isImplicit: true,
        })),
      )
      .onDuplicateKeyUpdate({ set: { sentForStart: start } })
  }
}

export default TournamentRemindersRepository
