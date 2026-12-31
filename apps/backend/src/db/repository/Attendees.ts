import type { MySql2Database } from 'drizzle-orm/mysql2'
import { eq, inArray, isNull, and } from 'drizzle-orm'
import type { AttendeeEntry } from '@repo/shared/src/api/general/attendees/listAttendees.schema'
import { UserStatus } from '@repo/shared/src/api/typeList.schema'
import { TournamentStatus } from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import usersTable from '../schema/users'
import etiPlayersTable from '../schema/independent/etiPlayers'
import etiGameSessionsTable from '../schema/independent/etiGameSessions'
import etiPlayerLinksTable from '../schema/independent/etiPlayerLinks'
import gamesTable from '../schema/independent/games'
import seatingPlansTable from '../schema/seating/seatingPlans'
import seatingElementsTable from '../schema/seating/seatingElements'
import seatingSeatsTable from '../schema/seating/seatingSeats'
import seatingOccupantsTable from '../schema/seating/seatingOccupants'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'

// A draft is not public yet and a finished tournament is over, so neither belongs on a card
export const LISTED_TOURNAMENT_STATUSES = [
  TournamentStatus.REGISTRATION,
  TournamentStatus.CHECK_IN,
  TournamentStatus.RUNNING,
]

class AttendeesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  async findAll(): Promise<AttendeeEntry[]> {
    const users = await this.db
      .select({
        id: usersTable.id,
        username: usersTable.username,
        nickname: usersTable.nickname,
        clanTag: usersTable.clanTag,
        steam: usersTable.steam,
        discord: usersTable.discord,
        battleNet: usersTable.battleNet,
        epic: usersTable.epic,
      })
      .from(usersTable)
      .where(eq(usersTable.status, UserStatus.ACTIVE))
      .execute()

    // only the active plan's seats count, a seat of another plan is a plan in preparation
    const seats = await this.db
      .select({
        userId: seatingOccupantsTable.userId,
        id: seatingSeatsTable.id,
        label: seatingSeatsTable.label,
      })
      .from(seatingOccupantsTable)
      .innerJoin(
        seatingSeatsTable,
        eq(seatingOccupantsTable.seatId, seatingSeatsTable.id),
      )
      .innerJoin(
        seatingElementsTable,
        eq(seatingSeatsTable.elementId, seatingElementsTable.id),
      )
      .innerJoin(
        seatingPlansTable,
        eq(seatingElementsTable.planId, seatingPlansTable.id),
      )
      .where(eq(seatingPlansTable.isActive, true))
      .execute()

    // A player belongs to a user only through a link, which the user claimed or staff set. The name typed into the
    // client proves nothing, anyone can type someone else's.
    const playing = await this.db
      .selectDistinct({ userId: usersTable.id, gameName: gamesTable.name })
      .from(etiGameSessionsTable)
      .innerJoin(
        etiPlayersTable,
        eq(etiGameSessionsTable.playerId, etiPlayersTable.id),
      )
      .innerJoin(
        gamesTable,
        eq(etiGameSessionsTable.etiGameId, gamesTable.etiId),
      )
      .innerJoin(
        etiPlayerLinksTable,
        and(
          eq(etiPlayerLinksTable.source, etiPlayersTable.source),
          eq(etiPlayerLinksTable.sourceKey, etiPlayersTable.sourceKey),
        ),
      )
      .innerJoin(usersTable, eq(usersTable.id, etiPlayerLinksTable.userId))
      .where(
        and(
          isNull(etiGameSessionsTable.endedAt),
          eq(usersTable.status, UserStatus.ACTIVE),
        ),
      )
      .execute()

    const memberships = await this.db
      .select({
        userId: tournamentTeamMembersTable.userId,
        id: tournamentsTable.id,
        name: tournamentsTable.name,
      })
      .from(tournamentTeamMembersTable)
      .innerJoin(
        tournamentsTable,
        eq(tournamentTeamMembersTable.tournamentId, tournamentsTable.id),
      )
      .where(inArray(tournamentsTable.status, LISTED_TOURNAMENT_STATUSES))
      .execute()

    const seatByUser = new Map(seats.map((seat) => [seat.userId, seat]))

    const gamesByUser = new Map<number, string[]>()
    for (const row of playing) {
      gamesByUser.set(row.userId, [
        ...(gamesByUser.get(row.userId) ?? []),
        row.gameName,
      ])
    }

    const tournamentsByUser = new Map<number, { id: number; name: string }[]>()
    for (const row of memberships) {
      // a guest of a team has no user
      if (row.userId === null) continue
      const list = tournamentsByUser.get(row.userId) ?? []
      list.push({ id: row.id, name: row.name })
      tournamentsByUser.set(row.userId, list)
    }

    return users
      .map((user) => {
        const seat = seatByUser.get(user.id)
        const displayName = user.nickname ?? user.username
        return {
          id: user.id,
          displayName,
          username: user.username,
          clanTag: user.clanTag,
          steam: user.steam,
          discord: user.discord,
          battleNet: user.battleNet,
          epic: user.epic,
          seat: seat ? { id: seat.id, label: seat.label } : null,
          playing: gamesByUser.get(user.id) ?? [],
          tournaments: tournamentsByUser.get(user.id) ?? [],
        }
      })
      .sort((a, b) =>
        a.displayName.localeCompare(b.displayName, undefined, {
          sensitivity: 'accent',
        }),
      )
  }
}

export default AttendeesRepository
