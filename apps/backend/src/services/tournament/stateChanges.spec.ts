import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { resolveTournamentSettings } from '@repo/shared/src/api/gaming/tournaments/tournamentSettings'
import {
  errorOf,
  find,
  playBySeed,
  stateOf,
  teamsBySlot,
  tournamentOf,
  userOf,
} from '~/tests/tournament/engine'
import { ErrorCodes } from '../../fastify/errors/customErrors'
import { generateMatches } from './generateMatches'
import {
  confirmResult,
  disputeResult,
  reportResult,
  resetTournament,
  setResult,
  startTournament,
  toEngineTournament,
  withdrawTeam,
} from './stateChanges'
import { computeStandings } from './standings'
import type {
  EngineMatch,
  ResultInput,
  StateTeam,
  StateChange,
  TournamentState,
} from './types'

const { BRACKET, ROUND, PLAYOFFS } = TournamentMatchStage
const { SINGLE_ELIMINATION, GROUPS_PLAYOFFS, SWISS } = TournamentMode
const { DRAFT, REGISTRATION, CHECK_IN, RUNNING, DONE } = TournamentStatus
const { REGISTERED, CHECKED_IN, PLAYING, NOT_STARTED, WITHDRAWN } =
  TournamentTeamStatus
const { READY, REPORTED, DISPUTED } = TournamentMatchStatus

const never = () => 0

// A team of the given id with that many members, user ids id * 10 + 1, id * 10 + 2, …
const teamOf = (
  id: number,
  memberCount: number,
  status: TournamentTeamStatus = REGISTERED,
  seed: number | null = null,
): StateTeam => ({
  id,
  status,
  seed,
  memberUserIds: Array.from(
    { length: memberCount },
    (_, index) => id * 10 + index + 1,
  ),
})

const openState = (
  teams: StateTeam[],
  status: TournamentStatus = REGISTRATION,
  mode: TournamentMode = SINGLE_ELIMINATION,
  minTeamSize = 2,
): TournamentState => ({
  mode,
  status,
  settings: resolveTournamentSettings(mode, {}),
  minTeamSize,
  teams,
  matches: [],
})

// The score result of a match in slot order, the first team wins by 1:0 when firstWins is true
const scoreInput = (match: EngineMatch, firstWins = true): ResultInput[] =>
  teamsBySlot(match).map((teamId, index) => ({
    teamId,
    score: (index === 0) === firstWins ? 1 : 0,
    rank: null,
  }))

const matchOf = (matches: EngineMatch[] | undefined, key: string) => {
  const match = matches?.find((candidate) => candidate.key === key)

  if (!match) {
    throw new Error(`no match ${key}`)
  }

  return match
}

// Four teams: 101 plays 104 and 102 plays 103 in the first round, the winners play the final
const fourTeams = () => {
  const tournament = tournamentOf(SINGLE_ELIMINATION, 4)

  return {
    tournament,
    state: stateOf(tournament),
    first: find(tournament, BRACKET, 1, 0),
    second: find(tournament, BRACKET, 1, 1),
    final: find(tournament, BRACKET, 2, 0),
  }
}

// The first match of the four teams, reported by the user of team 101
const reportedFirst = () => {
  const { state, first, ...rest } = fourTeams()
  const change = reportResult(state, first.key, userOf(101), scoreInput(first))

  return { ...rest, first, state: { ...state, matches: change.matches! } }
}

describe('toEngineTournament', () => {
  it('takes the playing teams with their seeds', () => {
    const state = openState(
      [
        teamOf(1, 2, PLAYING, 2),
        teamOf(2, 2, NOT_STARTED),
        teamOf(3, 2, PLAYING, 1),
      ],
      RUNNING,
    )

    expect(toEngineTournament(state)).toEqual({
      mode: state.mode,
      settings: state.settings,
      teams: [
        { id: 1, seed: 2 },
        { id: 3, seed: 1 },
      ],
      matches: [],
    })
  })

  it('takes a withdrawn team as one that stays in the standings', () => {
    const state = openState(
      [teamOf(1, 2, PLAYING, 1), teamOf(2, 2, WITHDRAWN, 2)],
      RUNNING,
      SWISS,
    )

    expect(toEngineTournament(state).teams).toEqual([
      { id: 1, seed: 1 },
      { id: 2, seed: 2, isWithdrawn: true },
    ])
  })
})

describe('startTournament', () => {
  it('lets the teams with enough members play when started from the registration', () => {
    const state = openState([teamOf(1, 2), teamOf(2, 2), teamOf(3, 1)])

    const change = startTournament(state, never)

    expect(change.status).toBe(RUNNING)
    expect(change.teams).toEqual([
      { id: 1, status: PLAYING, seed: expect.any(Number) as number },
      { id: 2, status: PLAYING, seed: expect.any(Number) as number },
      { id: 3, status: NOT_STARTED, seed: null },
    ])
    expect(change.matches?.length).toBeGreaterThan(0)
  })

  it('lets only the checked in teams play when started from the check-in', () => {
    const state = openState(
      [
        teamOf(1, 2, CHECKED_IN),
        teamOf(2, 2, CHECKED_IN),
        // complete, but did not check in
        teamOf(3, 2, REGISTERED),
        // checked in, but too small
        teamOf(4, 1, CHECKED_IN),
      ],
      CHECK_IN,
    )

    expect(
      startTournament(state, never).teams?.map(({ id, status }) => [
        id,
        status,
      ]),
    ).toEqual([
      [1, PLAYING],
      [2, PLAYING],
      [3, NOT_STARTED],
      [4, NOT_STARTED],
    ])
  })

  it('counts a guest as a member', () => {
    const state = openState([
      { ...teamOf(1, 1), memberUserIds: [11, null] },
      { ...teamOf(2, 1), memberUserIds: [null, null] },
    ])

    expect(
      startTournament(state, never).teams?.map(({ status }) => status),
    ).toEqual([PLAYING, PLAYING])
  })

  it('seeds the seeded teams first and shuffles the others with random', () => {
    const state = openState([
      teamOf(1, 2, REGISTERED, 2),
      teamOf(2, 2, REGISTERED, 1),
      teamOf(3, 2),
      teamOf(4, 2),
      teamOf(5, 2),
    ])
    const seedsOf = (random: () => number) =>
      Object.fromEntries(
        startTournament(state, random).teams?.map(({ id, seed }) => [
          id,
          seed,
        ]) ?? [],
      )

    // Fisher-Yates from the back: a random of 0 always swaps with the first one, which turns 3, 4, 5 into 4, 5, 3
    expect(seedsOf(never)).toEqual({ 1: 2, 2: 1, 3: 5, 4: 3, 5: 4 })
    // a random just below 1 leaves everything where it is
    expect(seedsOf(() => 0.999)).toEqual({ 1: 2, 2: 1, 3: 3, 4: 4, 5: 5 })
  })

  it('numbers the seeds without gaps when a seeded team does not play', () => {
    const state = openState(
      [
        teamOf(1, 2, CHECKED_IN, 1),
        teamOf(2, 2, REGISTERED, 2),
        teamOf(3, 2, CHECKED_IN, 3),
      ],
      CHECK_IN,
    )

    expect(
      startTournament(state, never).teams?.map(({ id, seed }) => [id, seed]),
    ).toEqual([
      [1, 1],
      [2, null],
      [3, 2],
    ])
  })

  it('starts with the matches of the mode, the seeds in order', () => {
    const state = openState([
      teamOf(1, 2, REGISTERED, 3),
      teamOf(2, 2, REGISTERED, 1),
      teamOf(3, 2, REGISTERED, 2),
    ])

    expect(startTournament(state, never).matches).toEqual(
      generateMatches(SINGLE_ELIMINATION, state.settings, [2, 3, 1]),
    )
  })

  it('refuses to start with one eligible team', () => {
    const state = openState([teamOf(1, 2), teamOf(2, 1)])

    expect(errorOf(() => startTournament(state, never))).toBe(
      ErrorCodes.tournamentNotEnoughTeams,
    )
  })

  it('refuses to start when the groups need more teams', () => {
    const state = openState(
      [teamOf(1, 2), teamOf(2, 2), teamOf(3, 2), teamOf(4, 2)],
      REGISTRATION,
      GROUPS_PLAYOFFS,
    )

    expect(errorOf(() => startTournament(state, never))).toBe(
      ErrorCodes.tournamentNotEnoughTeamsForGroups,
    )
  })

  it.each([DRAFT, RUNNING, DONE])(
    'refuses to start a %s tournament',
    (status) => {
      const state = openState([teamOf(1, 2), teamOf(2, 2)], status)

      expect(errorOf(() => startTournament(state, never))).toBe(
        ErrorCodes.tournamentNotOpen,
      )
    },
  )

  it('does not change the state', () => {
    const state = openState([teamOf(1, 2), teamOf(2, 2), teamOf(3, 2)])
    const before = structuredClone(state)

    startTournament(state, never)

    expect(state).toEqual(before)
  })
})

describe('resetTournament', () => {
  const running = () => {
    const { state } = fourTeams()

    return {
      ...state,
      teams: [
        ...state.teams.slice(0, 3),
        { ...state.teams[3], status: NOT_STARTED, seed: null },
      ],
    }
  }

  it.each([RUNNING, DONE])('resets a %s tournament', (status) => {
    const state = { ...running(), status }
    const before = structuredClone(state)

    expect(resetTournament(state)).toEqual({
      status: CHECK_IN,
      matches: [],
      teams: [
        { id: 101, status: CHECKED_IN, seed: 1 },
        { id: 102, status: CHECKED_IN, seed: 2 },
        { id: 103, status: CHECKED_IN, seed: 3 },
        { id: 104, status: REGISTERED, seed: null },
      ],
    })
    expect(state).toEqual(before)
  })

  it('lets a withdrawn team check in again', () => {
    const state = running()

    expect(
      resetTournament({
        ...state,
        teams: [{ ...state.teams[0], status: WITHDRAWN }],
      }).teams,
    ).toEqual([{ id: 101, status: CHECKED_IN, seed: 1 }])
  })

  it('registers a team that lost members while it played and removes an empty one', () => {
    const state = openState(
      [
        teamOf(101, 2, PLAYING, 1),
        teamOf(102, 1, PLAYING, 2),
        teamOf(103, 1, WITHDRAWN, 3),
        teamOf(104, 0, PLAYING, 4),
        teamOf(105, 0, NOT_STARTED),
      ],
      RUNNING,
    )

    expect(resetTournament(state)).toEqual({
      status: CHECK_IN,
      matches: [],
      teams: [
        { id: 101, status: CHECKED_IN, seed: 1 },
        { id: 102, status: REGISTERED, seed: 2 },
        { id: 103, status: REGISTERED, seed: 3 },
      ],
      removedTeamIds: [104, 105],
    })
  })

  it.each([DRAFT, REGISTRATION, CHECK_IN])(
    'refuses to reset a %s tournament',
    (status) => {
      expect(errorOf(() => resetTournament({ ...running(), status }))).toBe(
        ErrorCodes.tournamentNotRunning,
      )
    },
  )
})

describe('reportResult', () => {
  it('stores the result on the match and marks it reported by the team of the user', () => {
    const { state, first, second } = fourTeams()
    const before = structuredClone(state)

    const change = reportResult(state, first.key, userOf(101), [
      { teamId: 101, score: 16, rank: null },
      { teamId: 104, score: 12, rank: null },
    ])

    expect(change.status).toBeUndefined()
    expect(change.teams).toBeUndefined()
    expect(matchOf(change.matches, first.key)).toMatchObject({
      status: REPORTED,
      reportedByTeamId: 101,
    })
    expect(
      matchOf(change.matches, first.key).teams.map(
        ({ teamId, score, rank }) => ({ teamId, score, rank }),
      ),
    ).toEqual([
      { teamId: 101, score: 16, rank: 1 },
      { teamId: 104, score: 12, rank: 2 },
    ])
    expect(matchOf(change.matches, second.key)).toEqual(second)
    expect(state).toEqual(before)
  })

  it('stores the normalized result, not the given ranks', () => {
    const { state, first } = fourTeams()

    const change = reportResult(state, first.key, userOf(104), [
      { teamId: 101, score: 16, rank: 2 },
      { teamId: 104, score: 12, rank: 1 },
    ])

    expect(
      matchOf(change.matches, first.key).teams.map((team) => team.rank),
    ).toEqual([1, 2])
    expect(matchOf(change.matches, first.key).reportedByTeamId).toBe(104)
  })

  it('refuses an invalid result', () => {
    const { state, first } = fourTeams()

    expect(
      errorOf(() =>
        reportResult(state, first.key, userOf(101), [
          { teamId: 101, score: 5, rank: null },
          { teamId: 104, score: 5, rank: null },
        ]),
      ),
    ).toBe(ErrorCodes.tournamentResultInvalid)
  })

  it('refuses a user whose team is not in the match', () => {
    const { state, first } = fourTeams()

    expect(
      errorOf(() =>
        reportResult(state, first.key, userOf(102), scoreInput(first)),
      ),
    ).toBe(ErrorCodes.tournamentNotParticipant)
    expect(
      errorOf(() => reportResult(state, first.key, 99_999, scoreInput(first))),
    ).toBe(ErrorCodes.tournamentNotParticipant)
  })

  it('finds a member of a team next to a guest, and never a guest', () => {
    const { state, first } = fourTeams()
    const withGuests = {
      ...state,
      teams: state.teams.map((team) =>
        team.id === 101
          ? { ...team, memberUserIds: [null, userOf(101)] }
          : { ...team, memberUserIds: [null] },
      ),
    }

    expect(
      reportResult(withGuests, first.key, userOf(101), scoreInput(first))
        .matches,
    ).toBeDefined()
    // 104 has nobody who could report
    expect(
      errorOf(() =>
        reportResult(withGuests, first.key, userOf(104), scoreInput(first)),
      ),
    ).toBe(ErrorCodes.tournamentNotParticipant)
  })

  it('lets the reporting team report again, which overwrites the result', () => {
    const { state, first } = reportedFirst()

    const change = reportResult(state, first.key, userOf(101), [
      { teamId: 101, score: 2, rank: null },
      { teamId: 104, score: 3, rank: null },
    ])

    expect(matchOf(change.matches, first.key)).toMatchObject({
      status: REPORTED,
      reportedByTeamId: 101,
    })
    expect(
      matchOf(change.matches, first.key).teams.map((team) => team.rank),
    ).toEqual([2, 1])
  })

  it('does not let the other team report instead of confirming', () => {
    const { state, first } = reportedFirst()

    expect(
      errorOf(() =>
        reportResult(state, first.key, userOf(104), scoreInput(first, false)),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses a disputed match', () => {
    const { state, first } = reportedFirst()
    const disputed = {
      ...state,
      matches: disputeResult(state, first.key, userOf(104)).matches!,
    }

    expect(
      errorOf(() =>
        reportResult(disputed, first.key, userOf(101), scoreInput(first)),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses a match that waits for its teams', () => {
    const { tournament, first, final } = fourTeams()
    const state = stateOf(playBySeed(tournament, first))

    expect(matchOf(state.matches, final.key).teams).toHaveLength(1)
    expect(
      errorOf(() =>
        reportResult(state, final.key, userOf(101), [
          { teamId: 101, score: 1, rank: null },
        ]),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses a match that is done', () => {
    const { tournament, first } = fourTeams()
    const state = stateOf(playBySeed(tournament, first))

    expect(
      errorOf(() =>
        reportResult(state, first.key, userOf(101), scoreInput(first)),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses a bye', () => {
    const tournament = tournamentOf(SINGLE_ELIMINATION, 3)
    const bye = tournament.matches.find((match) => match.isBye)!
    const { teamId } = bye.teams[0]

    expect(
      errorOf(() =>
        reportResult(stateOf(tournament), bye.key, userOf(teamId), [
          { teamId, score: 1, rank: null },
        ]),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses an unknown match', () => {
    const { state, first } = fourTeams()

    expect(
      errorOf(() =>
        reportResult(state, 'nope', userOf(101), scoreInput(first)),
      ),
    ).toBe(ErrorCodes.notFound)
  })

  it.each([DRAFT, REGISTRATION, CHECK_IN, DONE])(
    'refuses to report in a %s tournament',
    (status) => {
      const { state, first } = fourTeams()

      expect(
        errorOf(() =>
          reportResult(
            { ...state, status },
            first.key,
            userOf(101),
            scoreInput(first),
          ),
        ),
      ).toBe(ErrorCodes.tournamentNotRunning)
    },
  )
})

describe('confirmResult', () => {
  it('lets the other team confirm, which applies the result', () => {
    const { state, first, final } = reportedFirst()
    const before = structuredClone(state)

    const change = confirmResult(state, first.key, userOf(104))

    expect(change.teams).toBeUndefined()
    expect(change.status).toBeUndefined()
    expect(matchOf(change.matches, first.key).status).toBe(
      TournamentMatchStatus.DONE,
    )
    expect(
      matchOf(change.matches, final.key).teams.map((team) => team.teamId),
    ).toEqual([101])
    expect(state).toEqual(before)
  })

  it('does not let the reporting team confirm its own result', () => {
    const { state, first } = reportedFirst()

    expect(errorOf(() => confirmResult(state, first.key, userOf(101)))).toBe(
      ErrorCodes.tournamentOwnReport,
    )
  })

  it('refuses a user whose team is not in the match', () => {
    const { state, first } = reportedFirst()

    expect(errorOf(() => confirmResult(state, first.key, userOf(102)))).toBe(
      ErrorCodes.tournamentNotParticipant,
    )
  })

  it('refuses a match nobody reported', () => {
    const { state, first } = fourTeams()

    expect(errorOf(() => confirmResult(state, first.key, userOf(104)))).toBe(
      ErrorCodes.tournamentMatchNotReady,
    )
  })

  it('refuses a match that is done', () => {
    const { state, first } = reportedFirst()
    const done = {
      ...state,
      matches: confirmResult(state, first.key, userOf(104)).matches!,
    }

    expect(errorOf(() => confirmResult(done, first.key, userOf(104)))).toBe(
      ErrorCodes.tournamentMatchNotReady,
    )
  })

  it('refuses an unknown match', () => {
    const { state } = reportedFirst()

    expect(errorOf(() => confirmResult(state, 'nope', userOf(104)))).toBe(
      ErrorCodes.notFound,
    )
  })

  it('refuses a tournament that is not running', () => {
    const { state, first } = reportedFirst()

    expect(
      errorOf(() =>
        confirmResult({ ...state, status: DONE }, first.key, userOf(104)),
      ),
    ).toBe(ErrorCodes.tournamentNotRunning)
  })

  it('finishes the tournament with the confirmed final', () => {
    const tournament = tournamentOf(SINGLE_ELIMINATION, 2)
    const [final] = tournament.matches
    const state = stateOf(tournament)
    const reported = {
      ...state,
      matches: reportResult(state, final.key, userOf(101), scoreInput(final))
        .matches!,
    }

    expect(confirmResult(reported, final.key, userOf(102)).status).toBe(DONE)
  })
})

describe('disputeResult', () => {
  it('lets the other team dispute, which keeps the result and moves nobody on', () => {
    const { state, first, final } = reportedFirst()
    const before = structuredClone(state)

    const change = disputeResult(state, first.key, userOf(104))

    expect(change.status).toBeUndefined()
    expect(change.teams).toBeUndefined()
    expect(matchOf(change.matches, first.key)).toMatchObject({
      status: DISPUTED,
      reportedByTeamId: 101,
    })
    expect(
      matchOf(change.matches, first.key).teams.map((team) => team.score),
    ).toEqual([1, 0])
    expect(matchOf(change.matches, final.key).teams).toEqual([])
    expect(state).toEqual(before)
  })

  it('does not let the reporting team dispute its own result', () => {
    const { state, first } = reportedFirst()

    expect(errorOf(() => disputeResult(state, first.key, userOf(101)))).toBe(
      ErrorCodes.tournamentOwnReport,
    )
  })

  it('refuses a user whose team is not in the match', () => {
    const { state, first } = reportedFirst()

    expect(errorOf(() => disputeResult(state, first.key, userOf(103)))).toBe(
      ErrorCodes.tournamentNotParticipant,
    )
  })

  it('refuses a match nobody reported', () => {
    const { state, first } = fourTeams()

    expect(errorOf(() => disputeResult(state, first.key, userOf(104)))).toBe(
      ErrorCodes.tournamentMatchNotReady,
    )
  })

  it('refuses a tournament that is not running', () => {
    const { state, first } = reportedFirst()

    expect(
      errorOf(() =>
        disputeResult({ ...state, status: DONE }, first.key, userOf(104)),
      ),
    ).toBe(ErrorCodes.tournamentNotRunning)
  })

  it('leaves a disputed match to the admin', () => {
    const { state, first, final } = reportedFirst()
    const disputed = {
      ...state,
      matches: disputeResult(state, first.key, userOf(104)).matches!,
    }

    const change = setResult(disputed, first.key, scoreInput(first, false))

    expect(matchOf(change.matches, first.key).status).toBe(
      TournamentMatchStatus.DONE,
    )
    expect(
      matchOf(change.matches, final.key).teams.map((team) => team.teamId),
    ).toEqual([104])
  })
})

describe('setResult', () => {
  it('sets the result of a ready match and moves the winner on', () => {
    const { state, first, final } = fourTeams()
    const before = structuredClone(state)

    const change = setResult(state, first.key, [
      { teamId: 101, score: 0, rank: null },
      { teamId: 104, score: 3, rank: null },
    ])

    expect(change.status).toBe(RUNNING)
    expect(change.teams).toBeUndefined()
    expect(
      matchOf(change.matches, first.key).teams.map((team) => team.rank),
    ).toEqual([2, 1])
    expect(
      matchOf(change.matches, final.key).teams.map((team) => team.teamId),
    ).toEqual([104])
    expect(state).toEqual(before)
  })

  it('sets a ready match nobody reported', () => {
    const { state, first } = fourTeams()

    expect(matchOf(state.matches, first.key).status).toBe(READY)
    expect(
      matchOf(setResult(state, first.key, scoreInput(first)).matches, first.key)
        .reportedByTeamId,
    ).toBeNull()
  })

  it('finishes the tournament with the last result', () => {
    const tournament = tournamentOf(SINGLE_ELIMINATION, 2)
    const [final] = tournament.matches

    expect(
      setResult(stateOf(tournament), final.key, scoreInput(final)).status,
    ).toBe(DONE)
  })

  it('corrects a done match of a finished tournament', () => {
    const tournament = tournamentOf(SINGLE_ELIMINATION, 2)
    const [final] = tournament.matches
    const state = stateOf(
      { ...tournament, matches: playBySeed(tournament, final).matches },
      DONE,
    )

    const change = setResult(state, final.key, scoreInput(final, false))

    expect(change.status).toBe(DONE)
    expect(
      matchOf(change.matches, final.key).teams.map((team) => team.rank),
    ).toEqual([2, 1])
  })

  it('refuses to correct a match whose followers have a result', () => {
    const { tournament, first, second, final } = fourTeams()
    const played = [first, second, final].reduce(
      (current, match) =>
        playBySeed(
          current,
          current.matches.find((candidate) => candidate.key === match.key)!,
        ),
      tournament,
    )

    expect(
      errorOf(() =>
        setResult(stateOf(played, DONE), first.key, scoreInput(first, false)),
      ),
    ).toBe(ErrorCodes.tournamentResultLocked)
  })

  it('normalizes the result before it applies it', () => {
    const { state, first } = fourTeams()

    const change = setResult(state, first.key, [
      { teamId: 101, score: 16, rank: 2 },
      { teamId: 104, score: 12, rank: 1 },
    ])

    expect(
      matchOf(change.matches, first.key).teams.map((team) => team.rank),
    ).toEqual([1, 2])
  })

  it('refuses an invalid result', () => {
    const { state, first } = fourTeams()

    expect(
      errorOf(() =>
        setResult(state, first.key, [
          { teamId: 101, score: 5, rank: null },
          { teamId: 104, score: 5, rank: null },
        ]),
      ),
    ).toBe(ErrorCodes.tournamentResultInvalid)
  })

  it('refuses a match that waits for its teams', () => {
    const { state, final } = fourTeams()

    expect(errorOf(() => setResult(state, final.key, scoreInput(final)))).toBe(
      ErrorCodes.tournamentMatchNotReady,
    )
  })

  it('refuses a bye', () => {
    const tournament = tournamentOf(SINGLE_ELIMINATION, 3)
    const bye = tournament.matches.find((match) => match.isBye)!

    expect(
      errorOf(() =>
        setResult(stateOf(tournament), bye.key, [
          { teamId: bye.teams[0].teamId, score: 1, rank: null },
        ]),
      ),
    ).toBe(ErrorCodes.tournamentMatchNotReady)
  })

  it('refuses an unknown match', () => {
    const { state, first } = fourTeams()

    expect(errorOf(() => setResult(state, 'nope', scoreInput(first)))).toBe(
      ErrorCodes.notFound,
    )
  })

  it.each([DRAFT, REGISTRATION, CHECK_IN])(
    'refuses to set a result in a %s tournament',
    (status) => {
      const { state, first } = fourTeams()

      expect(
        errorOf(() =>
          setResult({ ...state, status }, first.key, scoreInput(first)),
        ),
      ).toBe(ErrorCodes.tournamentNotRunning)
    },
  )
})

describe('the loaded match', () => {
  // What a client sees of the match: its status and the result shown
  const loadedOf = (state: TournamentState, key: string) => {
    const match = matchOf(state.matches, key)

    return {
      status: match.status,
      teams: match.teams.map(({ teamId, score, rank }) => ({
        teamId,
        score,
        rank,
      })),
    }
  }

  it('acts on a match that is still as it was loaded', () => {
    const { state, first } = reportedFirst()
    const loaded = loadedOf(state, first.key)

    expect(
      matchOf(
        confirmResult(state, first.key, userOf(104), loaded).matches,
        first.key,
      ).status,
    ).toBe(TournamentMatchStatus.DONE)
    expect(
      matchOf(
        disputeResult(state, first.key, userOf(104), loaded).matches,
        first.key,
      ).status,
    ).toBe(DISPUTED)
    expect(
      setResult(state, first.key, scoreInput(first), loaded).matches,
    ).toBeDefined()
  })

  it('refuses a result that was reported again since it was loaded', () => {
    const { state, first } = reportedFirst()
    const loaded = loadedOf(state, first.key)
    const reportedAgain = {
      ...state,
      matches: reportResult(
        state,
        first.key,
        userOf(101),
        scoreInput(first, false),
      ).matches!,
    }

    expect(
      errorOf(() =>
        confirmResult(reportedAgain, first.key, userOf(104), loaded),
      ),
    ).toBe(ErrorCodes.tournamentMatchChanged)
    expect(
      errorOf(() =>
        disputeResult(reportedAgain, first.key, userOf(104), loaded),
      ),
    ).toBe(ErrorCodes.tournamentMatchChanged)
    expect(
      errorOf(() =>
        setResult(reportedAgain, first.key, scoreInput(first), loaded),
      ),
    ).toBe(ErrorCodes.tournamentMatchChanged)
  })

  it('refuses to set the result of a match whose status changed since it was loaded', () => {
    const { state, first } = reportedFirst()
    const loaded = loadedOf(state, first.key)
    const disputed = {
      ...state,
      matches: disputeResult(state, first.key, userOf(104)).matches!,
    }

    expect(
      errorOf(() => setResult(disputed, first.key, scoreInput(first), loaded)),
    ).toBe(ErrorCodes.tournamentMatchChanged)
  })

  it('refuses a loaded result with a team the match does not have', () => {
    const { state, first } = reportedFirst()
    const loaded = loadedOf(state, first.key)

    expect(
      errorOf(() =>
        confirmResult(state, first.key, userOf(104), {
          teams: [...loaded.teams, { teamId: 999, score: 0, rank: 3 }],
        }),
      ),
    ).toBe(ErrorCodes.tournamentMatchChanged)
  })
})

describe('withdrawTeam', () => {
  // What the repository stores of a change, as the next state
  const applied = (
    state: TournamentState,
    change: StateChange,
  ): TournamentState => ({
    ...state,
    status: change.status ?? state.status,
    teams: state.teams.map((team) => {
      const changed = change.teams?.find((entry) => entry.id === team.id)

      return changed ? { ...team, ...changed } : team
    }),
    matches: change.matches ?? state.matches,
  })
  const playBySeedIn = (state: TournamentState, match: EngineMatch) =>
    applied(state, setResult(state, match.key, scoreInput(match)))
  const roundOf = (state: TournamentState, round: number) =>
    state.matches
      .filter((match) => match.stage === ROUND && match.round === round)
      .sort((a, b) => a.position - b.position)
  // Four teams, 2 rounds: 101 plays 103 and 102 plays 104 in round 1
  const swissOfFour = (topCut = 0) =>
    stateOf(tournamentOf(SWISS, 4, { topCut }))
  // Round 1 played by seed, round 2 pairs 101 v 102 and 103 v 104
  const afterFirstRound = (topCut = 0) => {
    const state = swissOfFour(topCut)

    return roundOf(state, 1).reduce(playBySeedIn, state)
  }

  it('gives the open match to the opponent', () => {
    const state = swissOfFour()
    const change = withdrawTeam(state, 103)

    expect(change.teams).toEqual([{ id: 103, status: WITHDRAWN, seed: 3 }])
    expect(change.status).toBeUndefined()
    expect(matchOf(change.matches, roundOf(state, 1)[0].key)).toMatchObject({
      status: TournamentMatchStatus.DONE,
      teams: [
        { teamId: 101, score: 1, rank: 1 },
        { teamId: 103, score: 0, rank: 2 },
      ],
    })
  })

  it('counts the remaining rounds as losses', () => {
    const withdrawn = applied(swissOfFour(), withdrawTeam(swissOfFour(), 103))
    const firstDone = playBySeedIn(withdrawn, roundOf(withdrawn, 1)[1])
    const [final] = roundOf(firstDone, 2).filter((match) => !match.isBye)
    const done = playBySeedIn(firstDone, final)
    const row = computeStandings(toEngineTournament(done)).find(
      (entry) => entry.teamId === 103,
    )

    expect(done.status).toBe(DONE)
    expect(row).toMatchObject({
      played: 2,
      wins: 0,
      losses: 2,
      points: 0,
      roundValues: [0, 0],
    })
  })

  it('gives the bye to another team after a drop-out', () => {
    const withdrawn = applied(swissOfFour(), withdrawTeam(swissOfFour(), 103))
    const firstDone = playBySeedIn(withdrawn, roundOf(withdrawn, 1)[1])
    const second = roundOf(firstDone, 2)

    expect(second.map((match) => [match.isBye, teamsBySlot(match)])).toEqual([
      [false, [101, 102]],
      [true, [104]],
    ])
  })

  it('keeps a withdrawn team out of the top cut', () => {
    const paired = afterFirstRound(2)
    const withdrawn = applied(paired, withdrawTeam(paired, 101))
    const done = playBySeedIn(withdrawn, roundOf(withdrawn, 2)[1])
    const topCut = done.matches.filter((match) => match.stage === PLAYOFFS)

    expect(topCut.map(teamsBySlot)).toEqual([[102, 103]])
  })

  it('refuses a drop-out during the top cut', () => {
    const paired = afterFirstRound(2)
    const done = roundOf(paired, 2).reduce(playBySeedIn, paired)

    expect(errorOf(() => withdrawTeam(done, 102))).toBe(
      ErrorCodes.tournamentWithdrawUnsupported,
    )
  })

  it('refuses another mode', () => {
    expect(errorOf(() => withdrawTeam(fourTeams().state, 101))).toBe(
      ErrorCodes.tournamentWithdrawUnsupported,
    )
  })

  it('refuses a team that is withdrawn already or unknown', () => {
    const state = swissOfFour()
    const withdrawn = applied(state, withdrawTeam(state, 103))

    expect(errorOf(() => withdrawTeam(withdrawn, 103))).toBe(
      ErrorCodes.tournamentWithdrawUnsupported,
    )
    expect(errorOf(() => withdrawTeam(state, 999))).toBe(ErrorCodes.notFound)
  })

  it('refuses a tournament that is not running', () => {
    expect(
      errorOf(() => withdrawTeam({ ...swissOfFour(), status: DONE }, 101)),
    ).toBe(ErrorCodes.tournamentNotRunning)
  })

  it('finishes the tournament early when a drop-out leaves one team', () => {
    // 3 rounds, but after 101 and 102 dropped out in round 1 and 103 in round 2 only 104 is left to play
    const start = stateOf(tournamentOf(SWISS, 4, { rounds: 3 }))
    const without101 = applied(start, withdrawTeam(start, 101))
    const without102 = applied(without101, withdrawTeam(without101, 102))
    const change = withdrawTeam(without102, 103)
    const done = applied(without102, change)

    expect(roundOf(without102, 2).map(teamsBySlot)).toEqual([[103, 104]])
    expect(change.status).toBe(DONE)
    expect(roundOf(done, 3)).toEqual([])
    // 102 lost to 104, which won twice, so it is ahead of 101 by its Buchholz
    expect(
      computeStandings(toEngineTournament(done)).map((row) => [
        row.teamId,
        row.place,
      ]),
    ).toEqual([
      [104, 1],
      [103, 2],
      [102, 3],
      [101, 4],
    ])
  })

  it('finishes the tournament when the forfeit was the last match', () => {
    const paired = afterFirstRound()
    const almost = playBySeedIn(paired, roundOf(paired, 2)[1])

    expect(withdrawTeam(almost, 102).status).toBe(DONE)
  })
})
