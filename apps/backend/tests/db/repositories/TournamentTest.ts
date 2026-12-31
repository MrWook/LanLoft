import TournamentRepository from '../../../src/db/repository/Tournament'
import type { NewTeamMember } from '../../../src/db/repository/TournamentTeams'
import tournamentsTable, {
  TournamentsTable,
} from '../../../src/db/schema/tournament/tournaments'
import tournamentTeamsTable, {
  TournamentTeamsTable,
} from '../../../src/db/schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../../../src/db/schema/tournament/tournamentTeamMembers'
import { eq } from 'drizzle-orm'
import {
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

  // The teams and members go with it (onDelete cascade)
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
