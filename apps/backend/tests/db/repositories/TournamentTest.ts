import TournamentRepository from '../../../src/db/repository/Tournament'
import type { NewTeamMember } from '../../../src/db/repository/TournamentTeams'
import tournamentsTable, {
  TournamentsTable,
} from '../../../src/db/schema/tournament/tournaments'
import tournamentTeamsTable, {
  TournamentTeamsTable,
} from '../../../src/db/schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../../../src/db/schema/tournament/tournamentTeamMembers'
import tournamentMatchesTable, {
  TournamentMatchesTableNew,
} from '../../../src/db/schema/tournament/tournamentMatches'
import tournamentMatchTeamsTable from '../../../src/db/schema/tournament/tournamentMatchTeams'
import { asc, eq, inArray } from 'drizzle-orm'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

class TournamentTestRepository extends TournamentRepository {
  async seedEntry(overwriteEntry?: Partial<TournamentsTable>) {
    const values = {
      name: 'someTournament',
      gameName: null,
      mode: TournamentMode.SINGLE_ELIMINATION,
      status: TournamentStatus.REGISTRATION,
      teamSize: 2,
      minTeamSize: 1,
      maxTeams: null,
      startsAt: new Date('2025-10-10T18:00:00.000Z'),
      description: 'someDescription',
      rules: 'someRules',
      settings: {},
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      updatedAt: new Date('2025-10-10T10:00:00.000Z'),
      streamMatchId: null,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(tournamentsTable)
      .values(values)
      .execute()

    return { ...values, id: result[0].insertId }
  }

  // The first member is the captain and the members joined in the given order
  async seedTeam(
    tournamentId: number,
    overwriteEntry?: Partial<TournamentTeamsTable>,
    members: NewTeamMember[] = [],
  ) {
    const values = {
      tournamentId,
      name: 'someTeam',
      seed: null,
      status: TournamentTeamStatus.REGISTERED,
      createdAt: new Date('2025-10-10T10:00:00.000Z'),
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(tournamentTeamsTable)
      .values(values)
      .execute()
    const id = result[0].insertId

    if (members.length) {
      await this.db
        .insert(tournamentTeamMembersTable)
        .values(
          members.map((member, index) => ({
            tournamentId,
            teamId: id,
            userId: 'userId' in member ? member.userId : null,
            guestName: 'guestName' in member ? member.guestName : null,
            isCaptain: index === 0,
            joinedAt: new Date(Date.UTC(2025, 9, 10, 10, 0, index)),
          })),
        )
        .execute()
    }

    return { ...values, id }
  }

  // A match without links unless overwritten, the teams take the slots in the given order unless they name one
  async seedMatch(
    tournamentId: number,
    overwriteEntry?: Partial<TournamentMatchesTableNew>,
    teams: {
      teamId: number
      slot?: number
      score?: number | null
      rank?: number | null
    }[] = [],
  ) {
    const values = {
      tournamentId,
      stage: TournamentMatchStage.BRACKET,
      group: null,
      round: 1,
      position: 0,
      status: TournamentMatchStatus.PENDING,
      isBye: false,
      ...overwriteEntry,
    }
    const result = await this.db
      .insert(tournamentMatchesTable)
      .values(values)
      .execute()
    const id = result[0].insertId

    if (teams.length) {
      await this.db
        .insert(tournamentMatchTeamsTable)
        .values(
          teams.map((team, index) => ({
            matchId: id,
            teamId: team.teamId,
            slot: team.slot ?? index,
            score: team.score ?? null,
            rank: team.rank ?? null,
          })),
        )
        .execute()
    }

    return { ...values, id }
  }

  async findTeamRows(tournamentId: number) {
    return await this.db
      .select()
      .from(tournamentTeamsTable)
      .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
      .orderBy(asc(tournamentTeamsTable.id))
      .execute()
  }

  async findMemberRows(tournamentId: number) {
    return await this.db
      .select()
      .from(tournamentTeamMembersTable)
      .where(eq(tournamentTeamMembersTable.tournamentId, tournamentId))
      .execute()
  }

  async findMatchRows(tournamentId: number) {
    return await this.db
      .select()
      .from(tournamentMatchesTable)
      .where(eq(tournamentMatchesTable.tournamentId, tournamentId))
      .orderBy(asc(tournamentMatchesTable.id))
      .execute()
  }

  async findMatchTeamRows(matchIds: number[]) {
    if (!matchIds.length) {
      return []
    }

    return await this.db
      .select()
      .from(tournamentMatchTeamsTable)
      .where(inArray(tournamentMatchTeamsTable.matchId, matchIds))
      .execute()
  }

  // The teams, members and matches go with it (onDelete cascade)
  async deleteEntry(id: number) {
    await this.db
      .delete(tournamentsTable)
      .where(eq(tournamentsTable.id, id))
      .execute()
  }

  async deleteAll() {
    // eslint-disable-next-line drizzle/enforce-delete-with-where
    await this.db.delete(tournamentsTable).execute()
  }
}

export default TournamentTestRepository
