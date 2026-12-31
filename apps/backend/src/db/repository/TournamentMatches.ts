import type { MySql2Database } from 'drizzle-orm/mysql2'
import { and, asc, eq, inArray } from 'drizzle-orm'
import tournamentsTable from '../schema/tournament/tournaments'
import tournamentTeamsTable from '../schema/tournament/tournamentTeams'
import tournamentTeamMembersTable from '../schema/tournament/tournamentTeamMembers'
import tournamentMatchesTable, {
  type TournamentMatchesTableNew,
} from '../schema/tournament/tournamentMatches'
import tournamentMatchTeamsTable from '../schema/tournament/tournamentMatchTeams'
import gameServersTable from '../schema/gameServers'
import TournamentError from '../../services/tournament/TournamentError'
import {
  diffMatches,
  newlyReadyKeys,
} from '../../services/tournament/diffMatches'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import type {
  EngineMatch,
  EngineMatchTeam,
  StateChange,
  StateTeam,
  TournamentState,
} from '../../services/tournament/types'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  TournamentMatchStatus,
  type TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'

const { PENDING, READY, REPORTED, DONE } = TournamentMatchStatus

// key = String(id), nextKey = String(nextMatchId)
export interface StoredMatch extends EngineMatch {
  id: number
  reportedAt: Date | null
  finishedAt: Date | null
  server: { id: number; ip: string; port: string; gamedigId: string } | null
}

export type Transaction = Parameters<
  Parameters<MySql2Database['transaction']>[0]
>[0]

// A change as stored, for a hook that runs in its transaction right after it
export interface AppliedTournamentChange {
  transaction: Transaction
  tournamentId: number
  statusBefore: TournamentStatus
  statusAfter: TournamentStatus
  // the state after the change, its new matches still keyed as the change created them
  state: TournamentState
}

// Rejecting rolls the change back, so a hook that must not block it catches its own errors
export type AfterTournamentChange = (
  applied: AppliedTournamentChange,
) => Promise<void>

// The state a change leaves: the teams it names replace theirs, the ones it removes go, the matches it gives replace all
const stateAfter = (
  state: TournamentState,
  change: StateChange,
): TournamentState => {
  const changedTeams = new Map(
    (change.teams ?? []).map((team) => [team.id, team]),
  )
  const removedTeamIds = new Set(change.removedTeamIds)

  return {
    ...state,
    status: change.status ?? state.status,
    teams: state.teams
      .filter((team) => !removedTeamIds.has(team.id))
      .map((team) => {
        const changed = changedTeams.get(team.id)
        return changed === undefined
          ? team
          : { ...team, status: changed.status, seed: changed.seed }
      }),
    matches: change.matches ?? state.matches,
  }
}

// What the loading queries need, so that they run on the database as well as in a transaction
type Reader = Pick<MySql2Database, 'select'>

// Rows per statement, which keeps the statements of a big round robin below the packet limit
const BATCH_SIZE = 500

const batches = <T>(items: T[]): T[][] =>
  Array.from({ length: Math.ceil(items.length / BATCH_SIZE) }, (_, index) =>
    items.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE),
  )

const keyOf = (id: number | null): string | null =>
  id === null ? null : String(id)

// A match is told apart from the others of its tournament by where it is in the stages, which is how the ids of the
// matches just inserted are found again
const placeOf = (match: {
  stage: string
  group: number | null
  round: number
  position: number
}) => `${match.stage}:${match.group ?? 'none'}:${match.round}:${match.position}`

const loadMatches = async (
  reader: Reader,
  tournamentId: number,
): Promise<StoredMatch[]> => {
  const rows = await reader
    .select({ match: tournamentMatchesTable, server: gameServersTable })
    .from(tournamentMatchesTable)
    .leftJoin(
      gameServersTable,
      eq(gameServersTable.id, tournamentMatchesTable.gameServerId),
    )
    .where(eq(tournamentMatchesTable.tournamentId, tournamentId))
    .orderBy(
      asc(tournamentMatchesTable.stage),
      asc(tournamentMatchesTable.group),
      asc(tournamentMatchesTable.round),
      asc(tournamentMatchesTable.position),
      asc(tournamentMatchesTable.id),
    )
    .execute()
  const teamRows = await reader
    .select({
      matchId: tournamentMatchTeamsTable.matchId,
      teamId: tournamentMatchTeamsTable.teamId,
      slot: tournamentMatchTeamsTable.slot,
      score: tournamentMatchTeamsTable.score,
      rank: tournamentMatchTeamsTable.rank,
    })
    .from(tournamentMatchTeamsTable)
    .innerJoin(
      tournamentMatchesTable,
      eq(tournamentMatchesTable.id, tournamentMatchTeamsTable.matchId),
    )
    .where(eq(tournamentMatchesTable.tournamentId, tournamentId))
    .orderBy(
      asc(tournamentMatchTeamsTable.slot),
      asc(tournamentMatchTeamsTable.teamId),
    )
    .execute()

  const teamsByMatch = new Map<number, EngineMatchTeam[]>()
  for (const { matchId, ...team } of teamRows) {
    teamsByMatch.set(matchId, [...(teamsByMatch.get(matchId) ?? []), team])
  }

  return rows.map(({ match, server }) => ({
    id: match.id,
    key: String(match.id),
    stage: match.stage,
    group: match.group,
    round: match.round,
    position: match.position,
    status: match.status,
    isBye: match.isBye,
    nextKey: keyOf(match.nextMatchId),
    nextSlot: match.nextSlot,
    loserNextKey: keyOf(match.loserNextMatchId),
    loserNextSlot: match.loserNextSlot,
    placeFrom: match.placeFrom,
    reportedByTeamId: match.reportedByTeamId,
    reportedAt: match.reportedAt,
    finishedAt: match.finishedAt,
    server: server
      ? {
          id: server.id,
          ip: server.ip,
          port: server.port,
          gamedigId: server.gamedigId,
        }
      : null,
    teams: teamsByMatch.get(match.id) ?? [],
  }))
}

const loadTeams = async (
  reader: Reader,
  tournamentId: number,
): Promise<StateTeam[]> => {
  const teams = await reader
    .select({
      id: tournamentTeamsTable.id,
      status: tournamentTeamsTable.status,
      seed: tournamentTeamsTable.seed,
    })
    .from(tournamentTeamsTable)
    .where(eq(tournamentTeamsTable.tournamentId, tournamentId))
    .orderBy(asc(tournamentTeamsTable.id))
    .execute()
  const members = await reader
    .select({
      teamId: tournamentTeamMembersTable.teamId,
      userId: tournamentTeamMembersTable.userId,
    })
    .from(tournamentTeamMembersTable)
    .where(eq(tournamentTeamMembersTable.tournamentId, tournamentId))
    .orderBy(
      asc(tournamentTeamMembersTable.joinedAt),
      asc(tournamentTeamMembersTable.id),
    )
    .execute()

  return teams.map((team) => ({
    ...team,
    // null for a guest
    memberUserIds: members
      .filter((member) => member.teamId === team.id)
      .map((member) => member.userId),
  }))
}

// The match times follow from the status the match gets: a report is stamped when it is made (the reporting team can
// report again), a match that is not reported any more has no report time, and a match is finished when it becomes
// done and not any more when it leaves done.
const timestampsOf = (
  before: Pick<StoredMatch, 'status' | 'reportedAt' | 'finishedAt'> | undefined,
  after: EngineMatch,
  now: Date,
): { reportedAt: Date | null; finishedAt: Date | null } => {
  let reportedAt = before?.reportedAt ?? null
  if (after.status === REPORTED) {
    reportedAt = now
  } else if (after.status === PENDING || after.status === READY) {
    reportedAt = null
  }

  let finishedAt = before?.finishedAt ?? null
  if (after.status !== DONE) {
    finishedAt = null
  } else if (before?.status !== DONE) {
    finishedAt = now
  }

  return { reportedAt, finishedAt }
}

// The change gets the matches as the engine knows them, without what only the repository stores
const toEngineMatch = ({
  id: _id,
  reportedAt: _reportedAt,
  finishedAt: _finishedAt,
  server: _server,
  ...match
}: StoredMatch): EngineMatch => match

const isSameTime = (a: Date | null, b: Date | null) =>
  a === null || b === null ? a === b : a.getTime() === b.getTime()

const teamRowsOf = (matchId: number, match: EngineMatch) =>
  match.teams.map((team) => ({
    matchId,
    teamId: team.teamId,
    slot: team.slot,
    score: team.score,
    rank: team.rank,
  }))

class TournamentMatchesRepository {
  constructor(protected db: MySql2Database) {
    this.db = db
  }

  // By stage, group, round and position, the teams of a match by slot
  async findByTournament(tournamentId: number): Promise<StoredMatch[]> {
    return await loadMatches(this.db, tournamentId)
  }

  // Every change of a tournament's state runs through here. The tournament stays locked from loading its state until
  // the difference is stored, so two changes at the same moment (two confirmations, a confirmation and an admin's
  // result) run one after the other and the second one sees what the first stored. Read committed lets it see that,
  // and a change that throws, a TournamentError of the engine included, rolls everything back and is rethrown as it is.
  // Resolves the ids of the matches the change made ready, which the caller tells the players of.
  async applyChange(
    tournamentId: number,
    change: (state: TournamentState) => StateChange,
    now: Date,
    afterChange?: AfterTournamentChange,
  ): Promise<number[]> {
    return await this.db.transaction(
      async (transaction) => {
        const tournaments = await transaction
          .select({
            mode: tournamentsTable.mode,
            status: tournamentsTable.status,
            minTeamSize: tournamentsTable.minTeamSize,
            settings: tournamentsTable.settings,
          })
          .from(tournamentsTable)
          .where(eq(tournamentsTable.id, tournamentId))
          .for('update')
          .execute()
        if (!tournaments.length) {
          throw new TournamentError(ErrorCodes.notFound)
        }
        const { settings, ...tournament } = tournaments[0]

        const stored = await loadMatches(transaction, tournamentId)
        const teams = await loadTeams(transaction, tournamentId)
        const state: TournamentState = {
          ...tournament,
          settings: resolveTournamentSettings(tournament.mode, settings),
          teams,
          matches: stored.map(toEngineMatch),
        }

        // The change gets a copy: the state itself is what the difference is taken from, so a change that mutates what
        // it gets can't hide its own writes
        const applied = change(structuredClone(state))
        const readyIds = await this.store(
          transaction,
          tournamentId,
          state,
          stored,
          applied,
          now,
        )
        if (afterChange !== undefined) {
          const after = stateAfter(state, applied)
          await afterChange({
            transaction,
            tournamentId,
            statusBefore: state.status,
            statusAfter: after.status,
            state: after,
          })
        }
        return readyIds
      },
      { isolationLevel: 'read committed' },
    )
  }

  // False when the match is not one of the tournament's
  async setGameServer(
    tournamentId: number,
    matchId: number,
    gameServerId: number | null,
  ): Promise<boolean> {
    const result = await this.db
      .update(tournamentMatchesTable)
      .set({ gameServerId })
      .where(
        and(
          eq(tournamentMatchesTable.id, matchId),
          eq(tournamentMatchesTable.tournamentId, tournamentId),
        ),
      )
      .execute()
    return result[0].affectedRows > 0
  }

  // False when the match is not one of the tournament's; null takes the mark away
  async setStreamMatch(
    tournamentId: number,
    matchId: number | null,
  ): Promise<boolean> {
    return await this.db.transaction(async (transaction) => {
      // The tournament row first, as a reset or a correction locks it, so the two can't wait for each other
      const tournaments = await transaction
        .select({ id: tournamentsTable.id })
        .from(tournamentsTable)
        .where(eq(tournamentsTable.id, tournamentId))
        .for('update')
        .execute()
      if (!tournaments.length) {
        return false
      }

      if (matchId !== null) {
        const matches = await transaction
          .select({ id: tournamentMatchesTable.id })
          .from(tournamentMatchesTable)
          .where(
            and(
              eq(tournamentMatchesTable.id, matchId),
              eq(tournamentMatchesTable.tournamentId, tournamentId),
            ),
          )
          .for('update')
          .execute()
        if (!matches.length) {
          return false
        }
      }

      await transaction
        .update(tournamentsTable)
        .set({ streamMatchId: matchId })
        .where(eq(tournamentsTable.id, tournamentId))
        .execute()
      return true
    })
  }

  // Writes what the change differs from the loaded state in
  private async store(
    transaction: Transaction,
    tournamentId: number,
    state: TournamentState,
    stored: StoredMatch[],
    change: StateChange,
    now: Date,
  ): Promise<number[]> {
    if (change.status !== undefined && change.status !== state.status) {
      await transaction
        .update(tournamentsTable)
        .set({ status: change.status })
        .where(eq(tournamentsTable.id, tournamentId))
        .execute()
    }

    for (const team of change.teams ?? []) {
      const current = state.teams.find((candidate) => candidate.id === team.id)
      if (current?.status === team.status && current.seed === team.seed) {
        continue
      }

      await transaction
        .update(tournamentTeamsTable)
        .set({ status: team.status, seed: team.seed })
        .where(
          and(
            eq(tournamentTeamsTable.id, team.id),
            eq(tournamentTeamsTable.tournamentId, tournamentId),
          ),
        )
        .execute()
    }

    // Their members and places in matches go with them (onDelete cascade)
    if (change.removedTeamIds?.length) {
      await transaction
        .delete(tournamentTeamsTable)
        .where(
          and(
            inArray(tournamentTeamsTable.id, change.removedTeamIds),
            eq(tournamentTeamsTable.tournamentId, tournamentId),
          ),
        )
        .execute()
    }

    if (change.matches === undefined) {
      return []
    }

    return await this.storeMatches(
      transaction,
      tournamentId,
      state.matches,
      stored,
      change.matches,
      now,
    )
  }

  private async storeMatches(
    transaction: Transaction,
    tournamentId: number,
    before: EngineMatch[],
    stored: StoredMatch[],
    after: EngineMatch[],
    now: Date,
  ): Promise<number[]> {
    const { created, updated, removedKeys } = diffMatches(before, after)
    const storedByKey = new Map(stored.map((match) => [match.key, match]))

    // The matches they fed lose their link on their own (onDelete set null), their teams go with them
    for (const keys of batches(removedKeys)) {
      await transaction
        .delete(tournamentMatchesTable)
        .where(
          and(
            eq(tournamentMatchesTable.tournamentId, tournamentId),
            inArray(tournamentMatchesTable.id, keys.map(Number)),
          ),
        )
        .execute()
    }

    // The new matches are inserted without their links, which can point to each other
    for (const batch of batches(created)) {
      await transaction
        .insert(tournamentMatchesTable)
        .values(
          batch.map((match) => ({
            tournamentId,
            stage: match.stage,
            group: match.group,
            round: match.round,
            position: match.position,
            status: match.status,
            isBye: match.isBye,
            nextSlot: match.nextSlot,
            loserNextSlot: match.loserNextSlot,
            placeFrom: match.placeFrom,
            reportedByTeamId: match.reportedByTeamId,
            ...timestampsOf(undefined, match, now),
          })),
        )
        .execute()
    }

    // Which id each new key got. The rows that were not stored before are the ones just inserted, and each of them is
    // the only match of its place: a new match on the place of a kept one (or of another new one) would let a key
    // resolve to the wrong id, and the links would be stored wrongly.
    const createdIds = new Map<string, number>()
    if (created.length) {
      const storedIds = new Set(stored.map((match) => match.id))
      const rows = await transaction
        .select({
          id: tournamentMatchesTable.id,
          stage: tournamentMatchesTable.stage,
          group: tournamentMatchesTable.group,
          round: tournamentMatchesTable.round,
          position: tournamentMatchesTable.position,
        })
        .from(tournamentMatchesTable)
        .where(eq(tournamentMatchesTable.tournamentId, tournamentId))
        .execute()
      const insertedRows = rows.filter((row) => !storedIds.has(row.id))
      if (insertedRows.length !== created.length) {
        throw new Error(
          `${created.length} matches were created but ${insertedRows.length} were stored`,
        )
      }

      const keptPlaces = new Set(
        rows.filter((row) => storedIds.has(row.id)).map(placeOf),
      )
      const idsByPlace = new Map<string, number>()
      for (const row of insertedRows) {
        const place = placeOf(row)
        if (keptPlaces.has(place) || idsByPlace.has(place)) {
          throw new Error(`More than one match is at ${place}`)
        }
        idsByPlace.set(place, row.id)
      }

      for (const match of created) {
        const id = idsByPlace.get(placeOf(match))
        if (id === undefined) {
          throw new Error(`Match ${match.key} was not stored as created`)
        }
        createdIds.set(match.key, id)
      }
    }

    // A key is a match of the change: a created one or a kept stored one, the removed ones are gone
    const removed = new Set(removedKeys)
    const keptKeys = new Set(
      stored.map((match) => match.key).filter((key) => !removed.has(key)),
    )
    const idOf = (key: string): number => {
      const id = createdIds.get(key)
      if (id !== undefined) {
        return id
      }
      if (!keptKeys.has(key)) {
        throw new Error(`Match ${key} is not part of the change`)
      }
      return Number(key)
    }
    const linkOf = (key: string | null) => (key === null ? null : idOf(key))

    for (const match of created) {
      if (match.nextKey === null && match.loserNextKey === null) {
        continue
      }

      await transaction
        .update(tournamentMatchesTable)
        .set({
          nextMatchId: linkOf(match.nextKey),
          loserNextMatchId: linkOf(match.loserNextKey),
        })
        .where(eq(tournamentMatchesTable.id, idOf(match.key)))
        .execute()
    }

    for (const match of updated) {
      const old = storedByKey.get(match.key)
      if (!old) {
        throw new Error(`Match ${match.key} was updated but is not stored`)
      }
      const times = timestampsOf(old, match, now)
      const changes: Partial<TournamentMatchesTableNew> = {
        nextMatchId: linkOf(match.nextKey),
        loserNextMatchId: linkOf(match.loserNextKey),
      }
      if (old.status !== match.status) {
        changes.status = match.status
      }
      if (old.isBye !== match.isBye) {
        changes.isBye = match.isBye
      }
      if (old.nextSlot !== match.nextSlot) {
        changes.nextSlot = match.nextSlot
      }
      if (old.loserNextSlot !== match.loserNextSlot) {
        changes.loserNextSlot = match.loserNextSlot
      }
      if (old.placeFrom !== match.placeFrom) {
        changes.placeFrom = match.placeFrom
      }
      if (old.reportedByTeamId !== match.reportedByTeamId) {
        changes.reportedByTeamId = match.reportedByTeamId
      }
      if (!isSameTime(old.reportedAt, times.reportedAt)) {
        changes.reportedAt = times.reportedAt
      }
      if (!isSameTime(old.finishedAt, times.finishedAt)) {
        changes.finishedAt = times.finishedAt
      }

      await transaction
        .update(tournamentMatchesTable)
        .set(changes)
        .where(eq(tournamentMatchesTable.id, idOf(match.key)))
        .execute()
    }

    const updatedIds = updated.map((match) => idOf(match.key))
    for (const ids of batches(updatedIds)) {
      await transaction
        .delete(tournamentMatchTeamsTable)
        .where(inArray(tournamentMatchTeamsTable.matchId, ids))
        .execute()
    }

    const teamRows = [...created, ...updated].flatMap((match) =>
      teamRowsOf(idOf(match.key), match),
    )
    for (const batch of batches(teamRows)) {
      await transaction
        .insert(tournamentMatchTeamsTable)
        .values(batch)
        .execute()
    }

    return newlyReadyKeys(before, after).map(idOf)
  }
}

export default TournamentMatchesRepository
