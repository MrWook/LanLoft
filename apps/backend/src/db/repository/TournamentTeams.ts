import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTeamsTable, {
  TournamentTeamsTable,
} from '../schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import usersTable from '../schema/users'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingPlansTable from '../schema/seating/seatingPlans'
import TournamentError from '../../services/tournament/TournamentError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import isDuplicateEntry from '../isDuplicateEntry'
import isMissingReference from '../isMissingReference'
import {
  renameTeamGroup,
  syncTeamGroup,
} from '../../services/chat/syncTeamGroup'
import type { FeatureGroupChange } from '../../services/chat/syncFeatureGroup'
import {
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

// A member is a user or a guest the admin added by name
export type NewTeamMember = { userId: number } | { guestName: string }

export interface TournamentTeamMemberEntry {
  id: number
  userId: number | null
  username: string | null
  guestName: string | null
  isCaptain: boolean
  joinedAt: Date
}

export interface TournamentTeamWithMembers extends TournamentTeamsTable {
  members: TournamentTeamMemberEntry[]
}

type Transaction = Parameters<Parameters<MySql2Database['transaction']>[0]>[0]

interface LockedTournament {
  teamSize: number
  minTeamSize: number
  maxTeams: number | null
}

const TEAM_NAME_INDEX = 'tournamentTeams_tournamentId_name_unique'
const MEMBER_USER_INDEX = 'tournamentTeamMembers_tournamentId_userId_unique'
const MEMBER_USER_FOREIGN_KEY = 'tournamentTeamMembers_userId_users_id_fkey'
// Until a tournament runs no match refers to its teams, so an emptied team can go
const TEAMS_REMOVABLE_STATUSES = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

// Rolls a user's deletion back when the user is a member in a tournament it did not lock, see removeUserFromTeams
export class UnlockedTournaments extends Error {}

// Runs the action and turns a duplicate entry of one of the unique indexes into the error of its code. A member whose
// user is gone is refused as userNotFound: a sign-up that waited on the row of a user being deleted finds no user once
// the deletion commits.
const refuseDuplicates = async <T>(
  action: () => Promise<T>,
  codes: Record<string, ErrorCodes>,
): Promise<T> => {
  try {
    return await action()
  } catch (error) {
    for (const [indexName, code] of Object.entries(codes)) {
      if (isDuplicateEntry(error, indexName)) {
        throw new TournamentError(code)
      }
    }
    if (isMissingReference(error, MEMBER_USER_FOREIGN_KEY)) {
      throw new TournamentError(ErrorCodes.userNotFound)
    }
    throw error
  }
}

const toMemberRow = (
  tournamentId: number,
  teamId: number,
  member: NewTeamMember,
  isCaptain: boolean,
  joinedAt: Date,
) => ({
  tournamentId,
  teamId,
  userId: 'userId' in member ? member.userId : null,
  guestName: 'guestName' in member ? member.guestName : null,
  isCaptain,
  joinedAt,
})

class TournamentTeamsRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // The teams by seed with the unseeded ones last, each with its members in the order they joined
  async findByTournament(
    tournamentId: number,
  ): Promise<TournamentTeamWithMembers[]> {
    const teams = await this.db
      .select()
      .from(tournamentTeamsTable)
      .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
      .orderBy(
        asc(sql`${tournamentTeamsTable.seed} is null`),
        asc(tournamentTeamsTable.seed),
        asc(tournamentTeamsTable.createdAt),
        asc(tournamentTeamsTable.id),
      )
      .execute()
    if (!teams.length) {
      return []
    }

    const members = await this.db
      .select({
        id: tournamentTeamMembersTable.id,
        teamId: tournamentTeamMembersTable.teamId,
        userId: tournamentTeamMembersTable.userId,
        username: usersTable.username,
        guestName: tournamentTeamMembersTable.guestName,
        isCaptain: tournamentTeamMembersTable.isCaptain,
        joinedAt: tournamentTeamMembersTable.joinedAt,
      })
      .from(tournamentTeamMembersTable)
      .leftJoin(
        usersTable,
        eq(usersTable.id, tournamentTeamMembersTable.userId),
      )
      .where(eq(tournamentTeamMembersTable.tournamentId, tournamentId))
      .orderBy(
        asc(tournamentTeamMembersTable.joinedAt),
        asc(tournamentTeamMembersTable.id),
      )
      .execute()

    return teams.map((team) => ({
      ...team,
      members: members
        .filter((member) => member.teamId === team.id)
        .map(({ teamId: _teamId, ...member }) => member),
    }))
  }

  // The seat (id and label) of each team's captain on the active plan, one query for the tournament. A team whose captain is a
  // guest, has no seat, has no captain at all or sits on an inactive plan has no entry, so it never drops out of the
  // details
  async captainSeats(
    tournamentId: number,
  ): Promise<Map<number, { id: number; label: string }>> {
    const rows = await this.db
      .select({
        teamId: tournamentTeamMembersTable.teamId,
        seatId: seatingSeatsTable.id,
        label: seatingSeatsTable.label,
      })
      .from(tournamentTeamMembersTable)
      .innerJoin(
        seatingOccupantsTable,
        eq(seatingOccupantsTable.userId, tournamentTeamMembersTable.userId),
      )
      .innerJoin(
        seatingSeatsTable,
        eq(seatingSeatsTable.id, seatingOccupantsTable.seatId),
      )
      .innerJoin(
        seatingElementsTable,
        eq(seatingElementsTable.id, seatingSeatsTable.elementId),
      )
      .innerJoin(
        seatingPlansTable,
        and(
          eq(seatingPlansTable.id, seatingElementsTable.planId),
          eq(seatingPlansTable.isActive, true),
        ),
      )
      .where(
        and(
          eq(tournamentTeamMembersTable.tournamentId, tournamentId),
          eq(tournamentTeamMembersTable.isCaptain, true),
        ),
      )
      .execute()

    return new Map(
      rows.map((row) => [row.teamId, { id: row.seatId, label: row.label }]),
    )
  }

  async findMembership(
    tournamentId: number,
    userId: number,
  ): Promise<{ teamId: number; memberId: number; isCaptain: boolean } | null> {
    const result = await this.db
      .select({
        teamId: tournamentTeamMembersTable.teamId,
        memberId: tournamentTeamMembersTable.id,
        isCaptain: tournamentTeamMembersTable.isCaptain,
      })
      .from(tournamentTeamMembersTable)
      .where(
        and(
          eq(tournamentTeamMembersTable.tournamentId, tournamentId),
          eq(tournamentTeamMembersTable.userId, userId),
        ),
      )
      .execute()
    return result[0] ?? null
  }

  // Creates the team with its members, the first one is the captain
  async createTeam(
    tournamentId: number,
    team: {
      name: string
      status: TournamentTeamStatus
      members: NewTeamMember[]
    },
    allowedStatuses: TournamentStatus[],
  ): Promise<{ id: number; groupChange: FeatureGroupChange }> {
    return await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction, tournament) => {
        if (tournament.maxTeams !== null) {
          const [{ teams }] = await transaction
            .select({ teams: count() })
            .from(tournamentTeamsTable)
            .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
            .execute()
          if (teams >= tournament.maxTeams) {
            throw new TournamentError(ErrorCodes.tournamentFull)
          }
        }
        if (team.members.length > tournament.teamSize) {
          throw new TournamentError(ErrorCodes.tournamentTeamFull)
        }

        const now = new Date()
        const teamId = await refuseDuplicates(
          async () => {
            const [{ id }] = await transaction
              .insert(tournamentTeamsTable)
              .values({
                tournamentId,
                name: team.name,
                status: team.status,
                createdAt: now,
              })
              .$returningId()
            if (team.members.length) {
              await transaction
                .insert(tournamentTeamMembersTable)
                .values(
                  team.members.map((member, index) =>
                    toMemberRow(tournamentId, id, member, index === 0, now),
                  ),
                )
                .execute()
            }
            return id
          },
          {
            [TEAM_NAME_INDEX]: ErrorCodes.tournamentTeamNameTaken,
            [MEMBER_USER_INDEX]: ErrorCodes.tournamentAlreadySignedUp,
          },
        )
        // the chat group follows the team in the transaction that holds the tournament's lock
        return {
          id: teamId,
          groupChange: await syncTeamGroup(transaction, teamId),
        }
      },
    )
  }

  async addMember(
    tournamentId: number,
    teamId: number,
    member: NewTeamMember,
    allowedStatuses: TournamentStatus[],
  ): Promise<FeatureGroupChange> {
    return await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction, tournament) => {
        await this.requireTeam(transaction, tournamentId, teamId)
        const memberCount = await this.countMembers(transaction, teamId)
        if (memberCount >= tournament.teamSize) {
          throw new TournamentError(ErrorCodes.tournamentTeamFull)
        }

        await refuseDuplicates(
          async () =>
            await transaction
              .insert(tournamentTeamMembersTable)
              .values(
                toMemberRow(
                  tournamentId,
                  teamId,
                  member,
                  memberCount === 0,
                  new Date(),
                ),
              )
              .execute(),
          { [MEMBER_USER_INDEX]: ErrorCodes.tournamentAlreadySignedUp },
        )
        return await syncTeamGroup(transaction, teamId)
      },
    )
  }

  // With a team, a member of another team is refused as notFound, as a captain has no say over other teams
  async removeMember(
    tournamentId: number,
    memberId: number,
    allowedStatuses: TournamentStatus[],
    ofTeamId?: number,
    captainUserId?: number,
  ): Promise<FeatureGroupChange> {
    return await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction, tournament) => {
        if (captainUserId !== undefined && ofTeamId !== undefined) {
          await this.requireCaptain(
            transaction,
            tournamentId,
            ofTeamId,
            captainUserId,
          )
        }
        const members = await transaction
          .select()
          .from(tournamentTeamMembersTable)
          .where(
            and(
              eq(tournamentTeamMembersTable.id, memberId),
              eq(tournamentTeamMembersTable.tournamentId, tournamentId),
              ofTeamId === undefined
                ? undefined
                : eq(tournamentTeamMembersTable.teamId, ofTeamId),
            ),
          )
          .execute()
        if (!members.length) {
          throw new TournamentError(ErrorCodes.notFound)
        }

        await transaction
          .delete(tournamentTeamMembersTable)
          .where(eq(tournamentTeamMembersTable.id, memberId))
          .execute()
        // before afterMemberLeft, which may delete an emptied team the sync still has to read
        const groupChange = await syncTeamGroup(transaction, members[0].teamId)
        await this.afterMemberLeft(
          transaction,
          members[0],
          tournament.minTeamSize,
          true,
        )
        return groupChange
      },
    )
  }

  // Locks the tournaments the user plays in, in the order of their ids, so a user's deletion takes them before the
  // user's row as every team change does, and the two can't wait for each other. Returns the ids it locked.
  async lockTournamentsOf(
    transaction: Transaction,
    userId: number,
  ): Promise<number[]> {
    const locked = await transaction
      .select({ id: tournamentsTable.id })
      .from(tournamentsTable)
      .where(
        inArray(
          tournamentsTable.id,
          transaction
            .select({ id: tournamentTeamMembersTable.tournamentId })
            .from(tournamentTeamMembersTable)
            .where(eq(tournamentTeamMembersTable.userId, userId)),
        ),
      )
      .orderBy(asc(tournamentsTable.id))
      .for('update')
      .execute()
    return locked.map(({ id }) => id)
  }

  // Takes a user who is about to be deleted out of their teams, which the cascade would do without handing on the
  // captain. A team left empty goes only until the tournament starts: from then on its matches need it.
  // It runs once the user's row is locked, so no further sign-up of the user can commit, but one may have committed
  // between lockTournamentsOf and that lock. Its team must not change without its tournament's lock, which can't be
  // taken after the user's row without risking a deadlock with a sign-up, so the deletion starts over instead
  // (UnlockedTournaments) and then locks that tournament too.
  async removeUserFromTeams(
    transaction: Transaction,
    userId: number,
    lockedTournamentIds: readonly number[],
  ): Promise<void> {
    const memberships = await transaction
      .select({
        id: tournamentTeamMembersTable.id,
        teamId: tournamentTeamMembersTable.teamId,
        isCaptain: tournamentTeamMembersTable.isCaptain,
        tournamentId: tournamentTeamMembersTable.tournamentId,
        status: tournamentsTable.status,
        minTeamSize: tournamentsTable.minTeamSize,
      })
      .from(tournamentTeamMembersTable)
      .innerJoin(
        tournamentsTable,
        eq(tournamentsTable.id, tournamentTeamMembersTable.tournamentId),
      )
      .where(eq(tournamentTeamMembersTable.userId, userId))
      .execute()
    if (
      memberships.some(
        ({ tournamentId }) => !lockedTournamentIds.includes(tournamentId),
      )
    ) {
      throw new UnlockedTournaments()
    }
    for (const membership of memberships) {
      await transaction
        .delete(tournamentTeamMembersTable)
        .where(eq(tournamentTeamMembersTable.id, membership.id))
        .execute()
      await this.afterMemberLeft(
        transaction,
        membership,
        membership.minTeamSize,
        TEAMS_REMOVABLE_STATUSES.includes(membership.status),
      )
    }
  }

  async updateTeam(
    tournamentId: number,
    teamId: number,
    changes: { name?: string },
    allowedStatuses: TournamentStatus[],
    captainUserId?: number,
  ): Promise<number | null> {
    return await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction) => {
        await this.requireTeam(transaction, tournamentId, teamId)
        if (captainUserId !== undefined) {
          await this.requireCaptain(
            transaction,
            tournamentId,
            teamId,
            captainUserId,
          )
        }
        if (changes.name === undefined) {
          return null
        }

        await refuseDuplicates(
          async () =>
            await transaction
              .update(tournamentTeamsTable)
              .set({ name: changes.name })
              .where(eq(tournamentTeamsTable.id, teamId))
              .execute(),
          { [TEAM_NAME_INDEX]: ErrorCodes.tournamentTeamNameTaken },
        )
        // the id of the team's chat group, when it has one, so the route can tell its members
        return await renameTeamGroup(transaction, teamId)
      },
    )
  }

  // Checking in needs at least the minimum team size, checking out always works. With a member, the change is refused
  // unless that user is still in the team: the route found the membership before the lock, and a captain may have
  // kicked them or they may have left meanwhile.
  async setCheckedIn(
    tournamentId: number,
    teamId: number,
    checkedIn: boolean,
    allowedStatuses: TournamentStatus[],
    memberUserId?: number,
  ): Promise<void> {
    await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction, tournament) => {
        await this.requireTeam(transaction, tournamentId, teamId)
        if (memberUserId !== undefined) {
          await this.requireMember(
            transaction,
            tournamentId,
            teamId,
            memberUserId,
          )
        }
        if (checkedIn) {
          const memberCount = await this.countMembers(transaction, teamId)
          if (memberCount < tournament.minTeamSize) {
            throw new TournamentError(ErrorCodes.tournamentTeamIncomplete)
          }
        }

        await transaction
          .update(tournamentTeamsTable)
          .set({
            status: checkedIn
              ? TournamentTeamStatus.CHECKED_IN
              : TournamentTeamStatus.REGISTERED,
          })
          .where(eq(tournamentTeamsTable.id, teamId))
          .execute()
      },
    )
  }

  // The members go with the team (onDelete cascade)
  async removeTeam(
    tournamentId: number,
    teamId: number,
    allowedStatuses: TournamentStatus[],
  ): Promise<void> {
    await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction) => {
        await this.requireTeam(transaction, tournamentId, teamId)
        await transaction
          .delete(tournamentTeamsTable)
          .where(eq(tournamentTeamsTable.id, teamId))
          .execute()
      },
    )
  }

  // The given teams get the seeds 1 to n in that order, the other teams of the tournament none
  async setSeeds(
    tournamentId: number,
    teamIds: number[],
    allowedStatuses: TournamentStatus[],
  ): Promise<void> {
    await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction) => {
        const ownTeams = await transaction
          .select({ id: tournamentTeamsTable.id })
          .from(tournamentTeamsTable)
          .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
          .execute()
        const ownIds = new Set(ownTeams.map((team) => team.id))
        if (
          new Set(teamIds).size !== teamIds.length ||
          teamIds.some((id) => !ownIds.has(id))
        ) {
          throw new TournamentError(ErrorCodes.paramsInvalid)
        }

        await transaction
          .update(tournamentTeamsTable)
          .set({ seed: null })
          .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
          .execute()
        for (const [index, id] of teamIds.entries()) {
          await transaction
            .update(tournamentTeamsTable)
            .set({ seed: index + 1 })
            .where(eq(tournamentTeamsTable.id, id))
            .execute()
        }
      },
    )
  }

  // Locks the tournament until the transaction ends, so that counting its teams or members and adding one can't
  // happen twice at the same moment. Read committed lets the counts see what the transaction that held the
  // tournament before stored.
  private async withLockedTournament<T>(
    tournamentId: number,
    allowedStatuses: TournamentStatus[],
    action: (
      transaction: Transaction,
      tournament: LockedTournament,
    ) => Promise<T>,
  ): Promise<T> {
    return await this.db.transaction(
      async (transaction) => {
        const result = await transaction
          .select({
            status: tournamentsTable.status,
            teamSize: tournamentsTable.teamSize,
            minTeamSize: tournamentsTable.minTeamSize,
            maxTeams: tournamentsTable.maxTeams,
          })
          .from(tournamentsTable)
          .where(eq(tournamentsTable.id, tournamentId))
          .for('update')
          .execute()
        if (!result.length) {
          throw new TournamentError(ErrorCodes.notFound)
        }
        const { status, ...tournament } = result[0]
        if (!allowedStatuses.includes(status)) {
          throw new TournamentError(ErrorCodes.tournamentNotOpen)
        }

        return await action(transaction, tournament)
      },
      { isolationLevel: 'read committed' },
    )
  }

  // The member who joined first after the captain takes over when the captain leaves, a user before any guest, since a
  // guest can't act for the team. The team goes with its last member, unless it has to stay. A checked-in team that
  // drops below the minimum team size is only registered again, as the check-in refuses such a team and the start
  // would drop it without anyone being told to check in again.
  private async afterMemberLeft(
    transaction: Transaction,
    member: { teamId: number; isCaptain: boolean },
    minTeamSize: number,
    isEmptyTeamRemoved: boolean,
  ): Promise<void> {
    const remaining = await transaction
      .select({ id: tournamentTeamMembersTable.id })
      .from(tournamentTeamMembersTable)
      .where(eq(tournamentTeamMembersTable.teamId, member.teamId))
      .orderBy(
        asc(sql`${tournamentTeamMembersTable.userId} is null`),
        asc(tournamentTeamMembersTable.joinedAt),
        asc(tournamentTeamMembersTable.id),
      )
      .execute()
    const successor = remaining.at(0)
    if (!successor) {
      if (isEmptyTeamRemoved) {
        await transaction
          .delete(tournamentTeamsTable)
          .where(eq(tournamentTeamsTable.id, member.teamId))
          .execute()
        return
      }
    } else if (member.isCaptain) {
      await transaction
        .update(tournamentTeamMembersTable)
        .set({ isCaptain: true })
        .where(eq(tournamentTeamMembersTable.id, successor.id))
        .execute()
    }
    if (remaining.length < minTeamSize) {
      await transaction
        .update(tournamentTeamsTable)
        .set({ status: TournamentTeamStatus.REGISTERED })
        .where(
          and(
            eq(tournamentTeamsTable.id, member.teamId),
            eq(tournamentTeamsTable.status, TournamentTeamStatus.CHECKED_IN),
          ),
        )
        .execute()
    }
  }

  private async requireTeam(
    transaction: Transaction,
    tournamentId: number,
    teamId: number,
  ): Promise<void> {
    const result = await transaction
      .select({ id: tournamentTeamsTable.id })
      .from(tournamentTeamsTable)
      .where(
        and(
          eq(tournamentTeamsTable.id, teamId),
          eq(tournamentTeamsTable.tournamentId, tournamentId),
        ),
      )
      .execute()
    if (!result.length) {
      throw new TournamentError(ErrorCodes.notFound)
    }
  }

  private async requireMember(
    transaction: Transaction,
    tournamentId: number,
    teamId: number,
    userId: number,
  ): Promise<void> {
    const result = await transaction
      .select({ id: tournamentTeamMembersTable.id })
      .from(tournamentTeamMembersTable)
      .where(
        and(
          eq(tournamentTeamMembersTable.tournamentId, tournamentId),
          eq(tournamentTeamMembersTable.teamId, teamId),
          eq(tournamentTeamMembersTable.userId, userId),
        ),
      )
      .execute()
    if (!result.length) {
      throw new TournamentError(ErrorCodes.tournamentNotSignedUp)
    }
  }

  // The captain checked by the route may have left or handed the team on before the lock, so a captain's change checks
  // again on what the lock lets it see
  private async requireCaptain(
    transaction: Transaction,
    tournamentId: number,
    teamId: number,
    userId: number,
  ): Promise<void> {
    const result = await transaction
      .select({ id: tournamentTeamMembersTable.id })
      .from(tournamentTeamMembersTable)
      .where(
        and(
          eq(tournamentTeamMembersTable.tournamentId, tournamentId),
          eq(tournamentTeamMembersTable.teamId, teamId),
          eq(tournamentTeamMembersTable.userId, userId),
          eq(tournamentTeamMembersTable.isCaptain, true),
        ),
      )
      .execute()
    if (!result.length) {
      throw new TournamentError(ErrorCodes.accessDenied)
    }
  }

  private async countMembers(
    transaction: Transaction,
    teamId: number,
  ): Promise<number> {
    const [{ members }] = await transaction
      .select({ members: count() })
      .from(tournamentTeamMembersTable)
      .where(eq(tournamentTeamMembersTable.teamId, teamId))
      .execute()
    return members
  }
}

export default TournamentTeamsRepository
