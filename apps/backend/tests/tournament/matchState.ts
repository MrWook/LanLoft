import { vi } from 'vitest'
import {
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import TournamentMatchesRepository from '../../src/db/repository/TournamentMatches'
import type {
  EngineMatch,
  StateChange,
  TournamentState,
} from '../../src/services/tournament/types'
import { newlyReadyKeys } from '../../src/services/tournament/diffMatches'
import { stateOf, tournamentOf } from './engine'

// The match routes take the id of the match, which the stored matches use as their key
export const MATCH_ID = 8
export const MATCH_KEY = String(MATCH_ID)

// Two teams of one member each: team 101 is played by user 5 (the attendee of routeHarness), team 102 by user 6
export const TEAM_OF_USER_5 = 101
export const TEAM_OF_USER_6 = 102

interface FinalOptions {
  mode?: TournamentMode
  status?: TournamentStatus
  match?: Partial<EngineMatch>
}

// A running tournament of two teams with one ready match, which is the final (the first of an FFA's rounds)
export const finalState = ({
  mode = TournamentMode.SINGLE_ELIMINATION,
  status = TournamentStatus.RUNNING,
  match = {},
}: FinalOptions = {}): TournamentState => {
  const state = stateOf(tournamentOf(mode, 2), status)

  return {
    ...state,
    teams: state.teams.map((team, index) => ({
      ...team,
      memberUserIds: [5 + index],
    })),
    matches: state.matches.slice(0, 1).map((engineMatch) => ({
      ...engineMatch,
      key: MATCH_KEY,
      ...match,
    })),
  }
}

// The final after team 101 reported 3:1, which waits for the other team
export const reportedFinalState = (options: FinalOptions = {}) =>
  finalState({
    ...options,
    match: {
      status: TournamentMatchStatus.REPORTED,
      reportedByTeamId: TEAM_OF_USER_5,
      teams: [
        { teamId: TEAM_OF_USER_5, slot: 0, score: 3, rank: 1 },
        { teamId: TEAM_OF_USER_6, slot: 1, score: 1, rank: 2 },
      ],
      ...options.match,
    },
  })

// What the teams of the match would report in a 1v1 where team 101 wins
export const WIN_FOR_USER_5 = [
  { teamId: TEAM_OF_USER_5, score: 3, rank: null },
  { teamId: TEAM_OF_USER_6, score: 1, rank: null },
]

// What a client that loaded the match of the state sends along, so the route finds the match unchanged
export const loadedOf = (state: TournamentState) => {
  const match = state.matches.find(({ key }) => key === MATCH_KEY)!

  return {
    status: match.status,
    teams: match.teams.map(({ teamId, score, rank }) => ({
      teamId,
      score,
      rank,
    })),
  }
}

// applyChange runs the change on the given state, which is what the repository does inside its transaction, and
// records what the change returns. A change that throws makes applyChange reject with the same error. It resolves the
// ids of the matches that became ready like the repository does: the number in a stored key, and for a match the
// engine created the number after the matches that exist.
export const runChangeOn = (state: TournamentState) => {
  const changes: StateChange[] = []
  const applyChangeMock = vi
    .spyOn(TournamentMatchesRepository.prototype, 'applyChange')
    .mockImplementation(async (_id, change) => {
      const stateChange = change(structuredClone(state))
      changes.push(stateChange)

      const created = new Map(
        (stateChange.matches ?? [])
          .filter(
            (match) => !state.matches.some(({ key }) => key === match.key),
          )
          .map((match, index) => [match.key, 1000 + index]),
      )
      return newlyReadyKeys(
        state.matches,
        stateChange.matches ?? state.matches,
      ).map((key) => created.get(key) ?? Number(key))
    })

  return { applyChangeMock, changes }
}
