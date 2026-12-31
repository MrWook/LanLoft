import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTeamsTable, {
  TournamentTeamsTable,
} from '../schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import usersTable from '../schema/users'
import TournamentError from '../../services/tournament/TournamentError'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import isDuplicateEntry from '../isDuplicateEntry'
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
// Until a tournament runs no match refers to its teams, so an emptied team can go
const TEAMS_REMOVABLE_STATUSES = [
  TournamentStatus.DRAFT,
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
]

// Runs the action and turns a duplicate entry of one of the unique indexes into the error of its code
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
  ): Promise<{ id: number }> {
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
        return await refuseDuplicates(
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
            return { id }
          },
          {
            [TEAM_NAME_INDEX]: ErrorCodes.tournamentTeamNameTaken,
            [MEMBER_USER_INDEX]: ErrorCodes.tournamentAlreadySignedUp,
          },
        )
      },
    )
  }

  async addMember(
    tournamentId: number,
    teamId: number,
    member: NewTeamMember,
    allowedStatuses: TournamentStatus[],
  ): Promise<void> {
    await this.withLockedTournament(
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
  ): Promise<void> {
    await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction) => {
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
        await this.afterMemberLeft(transaction, members[0], true)
      },
    )
  }

  // Locks the tournaments the user plays in, in the order of their ids, so a user's deletion takes them before the
  // user's row as every team change does, and the two can't wait for each other
  async lockTournamentsOf(transaction: Transaction, userId: number) {
    await transaction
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
  }

  // Takes a user who is about to be deleted out of their teams, which the cascade would do without handing on the
  // captain. A team left empty goes only until the tournament starts: from then on its matches need it.
  async removeUserFromTeams(transaction: Transaction, userId: number) {
    const memberships = await transaction
      .select({
        id: tournamentTeamMembersTable.id,
        teamId: tournamentTeamMembersTable.teamId,
        isCaptain: tournamentTeamMembersTable.isCaptain,
        status: tournamentsTable.status,
      })
      .from(tournamentTeamMembersTable)
      .innerJoin(
        tournamentsTable,
        eq(tournamentsTable.id, tournamentTeamMembersTable.tournamentId),
      )
      .where(eq(tournamentTeamMembersTable.userId, userId))
      .execute()
    for (const membership of memberships) {
      await transaction
        .delete(tournamentTeamMembersTable)
        .where(eq(tournamentTeamMembersTable.id, membership.id))
        .execute()
      await this.afterMemberLeft(
        transaction,
        membership,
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
  ): Promise<void> {
    await this.withLockedTournament(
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
          return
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
      },
    )
  }

  // Checking in needs at least the minimum team size, checking out always works
  async setCheckedIn(
    tournamentId: number,
    teamId: number,
    checkedIn: boolean,
    allowedStatuses: TournamentStatus[],
  ): Promise<void> {
    await this.withLockedTournament(
      tournamentId,
      allowedStatuses,
      async (transaction, tournament) => {
        await this.requireTeam(transaction, tournamentId, teamId)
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
  // guest can't act for the team. The team goes with its last member, unless it has to stay.
  private async afterMemberLeft(
    transaction: Transaction,
    member: { teamId: number; isCaptain: boolean },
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
      .limit(1)
      .execute()
    if (!remaining.length) {
      if (isEmptyTeamRemoved) {
        await transaction
          .delete(tournamentTeamsTable)
          .where(eq(tournamentTeamsTable.id, member.teamId))
          .execute()
      }
    } else if (member.isCaptain) {
      await transaction
        .update(tournamentTeamMembersTable)
        .set({ isCaptain: true })
        .where(eq(tournamentTeamMembersTable.id, remaining[0].id))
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
