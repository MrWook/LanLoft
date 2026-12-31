import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { find, play, tournamentOf, userOf } from '~/tests/tournament/engine'
import {
  storedMatches,
  storedTeams,
  storedTournament,
} from '~/tests/tournament/stored'
import type { EngineTournament } from '~/src/services/tournament/types'
import {
  findLiveMatches,
  findOwnMatches,
  type CurrentTournamentData,
} from './toMatchSummaries'

const { BRACKET, LOSERS, ROUND, GROUP } = TournamentMatchStage
const { READY, PENDING, REPORTED, DISPUTED, DONE } = TournamentMatchStatus

const dataOf = (
  engine: EngineTournament,
  tournamentId = 1,
  name = 'LAN Cup',
): CurrentTournamentData => ({
  tournament: storedTournament({ id: tournamentId, name, mode: engine.mode }),
  teams: storedTeams(engine, tournamentId),
  matches: storedMatches(engine),
})

// The same data with the matches changed
const withMatches = (
  data: CurrentTournamentData,
  change: (match: CurrentTournamentData['matches'][number]) => object,
): CurrentTournamentData => ({
  ...data,
  matches: data.matches.map((match) => ({ ...match, ...change(match) })),
})

// Plays the match of the stage at the round and position, the better seed winning
const playFirst = (
  tournament: EngineTournament,
  stage: TournamentMatchStage,
  round: number,
  position: number,
  group: number | null = null,
) => {
  const match = find(tournament, stage, round, position, group)

  return play(tournament, match.key, [1, 2], [1, 0])
}

describe('findLiveMatches', () => {
  it('should list the open matches of an elimination and leave the pending ones out', () => {
    const data = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 8))

    const live = findLiveMatches([data], null)

    const readyIds = data.matches
      .filter((match) => match.status === READY)
      .map((match) => match.id)
    expect(readyIds).toHaveLength(4)
    expect(live.map((match) => match.matchId)).toEqual(readyIds)
    expect(live[0]).toEqual({
      tournamentId: 1,
      tournamentName: 'LAN Cup',
      matchId: readyIds[0],
      stage: BRACKET,
      group: null,
      round: 1,
      roundCount: 3,
      hasGrandFinal: false,
      status: READY,
      server: null,
      teams: [
        {
          teamId: 101,
          name: 'Team 101',
          score: null,
          rank: null,
          isOwn: false,
        },
        {
          teamId: 108,
          name: 'Team 108',
          score: null,
          rank: null,
          isOwn: false,
        },
      ],
    })
  })

  it('should count the rounds of the stage of every match and tell when a grand final follows', () => {
    let tournament = tournamentOf(TournamentMode.DOUBLE_ELIMINATION, 8)
    tournament = playFirst(tournament, BRACKET, 1, 0)
    tournament = playFirst(tournament, BRACKET, 1, 1)

    const live = findLiveMatches([dataOf(tournament)], null)

    expect(
      live.map(({ stage, round, roundCount, hasGrandFinal }) => ({
        stage,
        round,
        roundCount,
        hasGrandFinal,
      })),
    ).toEqual([
      { stage: BRACKET, round: 1, roundCount: 3, hasGrandFinal: true },
      { stage: BRACKET, round: 1, roundCount: 3, hasGrandFinal: true },
      { stage: BRACKET, round: 2, roundCount: 3, hasGrandFinal: true },
      { stage: LOSERS, round: 1, roundCount: 4, hasGrandFinal: true },
    ])
  })

  it('should mark the team of the user as own', () => {
    const data = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))

    const live = findLiveMatches([data], userOf(101))

    expect(
      live.map((match) =>
        match.teams.filter((team) => team.isOwn).map((team) => team.teamId),
      ),
    ).toEqual([[101], []])
  })

  it('should show the earliest round with open matches of a round robin only', () => {
    const start = tournamentOf(TournamentMode.ROUND_ROBIN, 4)

    const live = findLiveMatches([dataOf(start)], null)

    expect(live).toHaveLength(2)
    expect(live.map((match) => match.round)).toEqual([1, 1])
  })

  it('should move to the next round of a round robin when the round is played', () => {
    const start = tournamentOf(TournamentMode.ROUND_ROBIN, 4)
    const played = playFirst(playFirst(start, ROUND, 1, 0), ROUND, 1, 1)

    const live = findLiveMatches([dataOf(played)], null)

    expect(live.map((match) => match.round)).toEqual([2, 2])
  })

  it('should keep a round of a round robin until its last match is played', () => {
    const start = tournamentOf(TournamentMode.ROUND_ROBIN, 4)
    const played = playFirst(start, ROUND, 1, 0)

    const live = findLiveMatches([dataOf(played)], null)

    expect(live.map((match) => [match.round, match.status])).toEqual([
      [1, READY],
    ])
  })

  it('should take the earliest round of every group on its own', () => {
    const start = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8)
    // the first group plays its first round, the second one has not started
    const played = playFirst(playFirst(start, GROUP, 1, 0, 1), GROUP, 1, 1, 1)

    const live = findLiveMatches([dataOf(played)], null)

    expect(
      live.map((match) => [match.stage, match.group, match.round]),
    ).toEqual([
      [GROUP, 1, 2],
      [GROUP, 1, 2],
      [GROUP, 2, 1],
      [GROUP, 2, 1],
    ])
  })

  it('should show at most 6 matches', () => {
    const data = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 16))

    expect(data.matches.filter((match) => match.status === READY)).toHaveLength(
      8,
    )
    expect(findLiveMatches([data], null)).toHaveLength(6)
  })

  it('should put the ready matches ahead of the reported ones before it caps them', () => {
    const data = withMatches(
      dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 16)),
      (match) => (match.id <= 4 ? { status: REPORTED } : {}),
    )

    const live = findLiveMatches([data], null)

    expect(live).toHaveLength(6)
    expect(live.slice(0, 4).map((match) => match.status)).toEqual([
      READY,
      READY,
      READY,
      READY,
    ])
    expect(live.slice(4).map((match) => match.status)).toEqual([
      REPORTED,
      REPORTED,
    ])
  })

  it('should leave byes out', () => {
    const data = withMatches(
      dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)),
      (match) => (match.id === 1 ? { isBye: true } : {}),
    )

    expect(findLiveMatches([data], null).map((match) => match.matchId)).toEqual(
      [2],
    )
  })

  it('should show the address of the game server', () => {
    const data = withMatches(
      dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)),
      (match) =>
        match.id === 1
          ? {
              server: {
                id: 4,
                ip: '192.168.3.10',
                port: '27015',
                gamedigId: 'quake3',
              },
            }
          : {},
    )

    expect(findLiveMatches([data], null).map((match) => match.server)).toEqual([
      '192.168.3.10:27015',
      null,
    ])
  })

  it('should list the matches of every running tournament', () => {
    const cup = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))
    const league = dataOf(
      tournamentOf(TournamentMode.ROUND_ROBIN, 4),
      2,
      'League',
    )

    const live = findLiveMatches([cup, league], null)

    expect(live.map((match) => match.tournamentName)).toEqual([
      'LAN Cup',
      'LAN Cup',
      'League',
      'League',
    ])
  })

  it('should list nothing without running tournaments', () => {
    expect(findLiveMatches([], null)).toEqual([])
  })
})

describe('findOwnMatches', () => {
  it('should find the ready match of the team of the user', () => {
    const data = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))

    const own = findOwnMatches([data], userOf(101))

    expect(own).toHaveLength(1)
    expect(own[0]).toMatchObject({
      tournamentId: 1,
      tournamentName: 'LAN Cup',
      matchId: 1,
      stage: BRACKET,
      round: 1,
      status: READY,
    })
    expect(own[0].teams.map((team) => [team.teamId, team.isOwn])).toEqual([
      [101, true],
      [104, false],
    ])
  })

  it('should find a pending match when the team has no open one', () => {
    const start = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const played = playFirst(start, BRACKET, 1, 0)

    const own = findOwnMatches([dataOf(played)], userOf(101))

    expect(own).toHaveLength(1)
    expect(own[0]).toMatchObject({ round: 2, status: PENDING })
    expect(own[0].teams.map((team) => team.teamId)).toEqual([101])
  })

  it('should find the first open match of a round robin by round', () => {
    const start = tournamentOf(TournamentMode.ROUND_ROBIN, 4)
    const data = dataOf(start)

    expect(findOwnMatches([data], userOf(101))[0]).toMatchObject({ round: 1 })

    const played = playFirst(start, ROUND, 1, 0)
    const own = findOwnMatches([dataOf(played)], userOf(101))

    expect(own).toHaveLength(1)
    expect(own[0].round).toBe(2)
  })

  it.each([REPORTED, DISPUTED])(
    'should find a %s match before the later ready ones',
    (status) => {
      const start = tournamentOf(TournamentMode.ROUND_ROBIN, 4)
      const firstRound = find(start, ROUND, 1, 0)
      const played = play(start, firstRound.key, [1, 2], [1, 0])
      const data = dataOf(played)
      const ownRoundTwo = data.matches.find(
        (match) =>
          match.round === 2 && match.teams.some((team) => team.teamId === 101),
      )!

      const own = findOwnMatches(
        [
          withMatches(data, (match) =>
            match.id === ownRoundTwo.id ? { status } : {},
          ),
        ],
        userOf(101),
      )

      expect(own).toHaveLength(1)
      expect(own[0]).toMatchObject({
        matchId: ownRoundTwo.id,
        round: 2,
        status,
      })
    },
  )

  it('should prefer an open match to an earlier one that waits', () => {
    const data = dataOf(tournamentOf(TournamentMode.ROUND_ROBIN, 4))
    const waiting = withMatches(data, (match) =>
      match.round === 1 ? { status: PENDING } : {},
    )

    const own = findOwnMatches([waiting], userOf(101))

    expect(own).toHaveLength(1)
    expect(own[0]).toMatchObject({ round: 2, status: READY })
  })

  it('should find nothing for a user in no team', () => {
    const data = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))

    expect(findOwnMatches([data], 9)).toEqual([])
  })

  it('should find nothing for a team that is out', () => {
    const start = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const played = playFirst(start, BRACKET, 1, 0)

    expect(findOwnMatches([dataOf(played)], userOf(104))).toEqual([])
  })

  it('should find nothing for a team whose matches are all done', () => {
    const data = withMatches(
      dataOf(tournamentOf(TournamentMode.ROUND_ROBIN, 4)),
      () => ({ status: DONE }),
    )

    expect(findOwnMatches([data], userOf(101))).toEqual([])
  })

  it('should list one match for every tournament the user plays in', () => {
    const cup = dataOf(tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4))
    const league = dataOf(
      tournamentOf(TournamentMode.ROUND_ROBIN, 4),
      2,
      'League',
    )
    const other = dataOf(
      tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4),
      3,
      'Other',
    )
    // the user plays in the first two tournaments only
    const stranger = {
      ...other,
      teams: other.teams.map((team) => ({
        ...team,
        members: team.members.map((member) => ({ ...member, userId: 7 })),
      })),
    }

    const own = findOwnMatches([cup, league, stranger], userOf(101))

    expect(own.map((match) => match.tournamentName)).toEqual([
      'LAN Cup',
      'League',
    ])
  })
})
