import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
  TournamentMode,
  TournamentStatus,
  TournamentTeamStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import {
  find,
  play,
  playOut,
  tournamentOf,
  userOf,
} from '~/tests/tournament/engine'
import {
  storedMatches,
  storedTeams,
  storedTournament,
} from '~/tests/tournament/stored'
import type { EngineTournament } from '~/src/services/tournament/types'
import toTournamentDetails from './toTournamentDetails'

const { BRACKET, GROUP } = TournamentMatchStage

const detailsOf = (
  engine: EngineTournament,
  userId: number | null = null,
  overrides = {},
) =>
  toTournamentDetails(
    {
      ...storedTournament({ mode: engine.mode, ...overrides }),
      gameEtiId: 'q3',
    },
    storedTeams(engine),
    storedMatches(engine),
    userId,
    new Map(),
  )

describe('toTournamentDetails', () => {
  it('should map the tournament with the dates as ISO strings and the settings resolved', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

    const { tournament } = detailsOf(engine, null, {
      maxTeams: 8,
      settings: { bestOf: 3 },
    })

    expect(tournament).toEqual({
      id: 1,
      name: 'LAN Cup',
      gameName: 'Quake',
      gameEtiId: 'q3',
      mode: TournamentMode.SINGLE_ELIMINATION,
      status: TournamentStatus.RUNNING,
      teamSize: 1,
      minTeamSize: 1,
      maxTeams: 8,
      startsAt: '2019-11-22T14:00:00.000Z',
      description: 'Bring your own mouse',
      rules: 'Be nice',
      settings: {
        matchSize: 2,
        advancePerMatch: 1,
        thirdPlaceMatch: false,
        bestOf: 3,
        groupCount: 2,
        advancePerGroup: 2,
        pointsWin: 3,
        pointsDraw: 1,
        pointsLoss: 0,
        rounds: 3,
        pointsPerRank: [10, 8, 6, 5, 4, 3, 2, 1],
        topCut: 0,
      },
      createdAt: '2019-11-20T10:00:00.000Z',
    })
  })

  it('should leave out the rounds of a Swiss tournament whose rounds follow its teams', () => {
    const engine = tournamentOf(TournamentMode.SWISS, 4)

    const { tournament } = detailsOf(engine, null, { settings: {} })

    expect(tournament.settings).not.toHaveProperty('rounds')
  })

  it('should map the members of a team, a user by their username and a guest by their name', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 2)
    const [first, second] = storedTeams(engine)
    const joinedAt = new Date('2019-11-21T10:00:00.000Z')
    const teams = [
      {
        ...first,
        members: [
          ...first.members,
          {
            id: 7,
            userId: null,
            username: null,
            guestName: 'Gast Gustav',
            isCaptain: false,
            joinedAt,
          },
        ],
      },
      second,
    ]

    const details = toTournamentDetails(
      { ...storedTournament(), gameEtiId: null },
      teams,
      storedMatches(engine),
      null,
      new Map([[101, { id: 42, label: 'A12' }]]),
    )

    expect(details.tournament.gameEtiId).toBeNull()
    expect(details.teams).toEqual([
      {
        id: 101,
        name: 'Team 101',
        seed: 1,
        status: TournamentTeamStatus.PLAYING,
        captainSeat: { id: 42, label: 'A12' },
        members: [
          {
            id: 1010,
            userId: 1010,
            name: 'user1010',
            isGuest: false,
            isCaptain: true,
          },
          {
            id: 7,
            userId: null,
            name: 'Gast Gustav',
            isGuest: true,
            isCaptain: false,
          },
        ],
      },
      {
        id: 102,
        name: 'Team 102',
        seed: 2,
        status: TournamentTeamStatus.PLAYING,
        captainSeat: null,
        members: [
          {
            id: 1020,
            userId: 1020,
            name: 'user1020',
            isGuest: false,
            isCaptain: true,
          },
        ],
      },
    ])
  })

  it('should map the matches with their links, dates, server and teams', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 2)
    const [final] = storedMatches(engine)
    const reportedAt = new Date('2019-11-22T15:00:00.000Z')
    const finishedAt = new Date('2019-11-22T15:10:00.000Z')
    const match = {
      ...final,
      reportedByTeamId: 101,
      reportedAt,
      finishedAt,
      server: {
        id: 4,
        ip: '192.168.3.10',
        port: '27015',
        gamedigId: 'quake3',
      },
    }

    const details = toTournamentDetails(
      { ...storedTournament(), gameEtiId: null },
      storedTeams(engine),
      [match],
      null,
      new Map(),
    )

    expect(details.matches).toEqual([
      {
        id: 1,
        stage: BRACKET,
        group: null,
        round: 1,
        position: 0,
        status: TournamentMatchStatus.READY,
        isBye: false,
        nextMatchId: null,
        nextSlot: null,
        loserNextMatchId: null,
        loserNextSlot: null,
        placeFrom: 1,
        reportedByTeamId: 101,
        reportedAt: '2019-11-22T15:00:00.000Z',
        finishedAt: '2019-11-22T15:10:00.000Z',
        server: { id: 4, address: '192.168.3.10:27015' },
        teams: [
          { teamId: 101, slot: 0, score: null, rank: null },
          { teamId: 102, slot: 1, score: null, rank: null },
        ],
      },
    ])
  })

  it('should link a match to the match its winner goes to', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4, {
      thirdPlaceMatch: true,
    })

    const { matches } = detailsOf(engine)

    const semi = matches.find((match) => match.round === 1)!
    const final = matches.find(
      (match) => match.round === 2 && match.stage === BRACKET,
    )!
    const thirdPlace = matches.find(
      (match) => match.stage === TournamentMatchStage.THIRD_PLACE,
    )!
    expect(semi.nextMatchId).toBe(final.id)
    expect(semi.loserNextMatchId).toBe(thirdPlace.id)
    expect(semi.nextSlot).not.toBeNull()
  })

  it('should give the standings without places before the end and with them after it', () => {
    const start = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

    expect(detailsOf(start).standings.map((row) => row.place)).toEqual([
      null,
      null,
      null,
      null,
    ])

    const finished = playOut(start)

    expect(
      detailsOf(finished).standings.map((row) => [row.teamId, row.place]),
    ).toEqual([
      [101, 1],
      [102, 2],
      [103, 3],
      [104, 3],
    ])
  })

  it('should give no standings before the tournament has started', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)
    const registered = toTournamentDetails(
      {
        ...storedTournament({ status: TournamentStatus.REGISTRATION }),
        gameEtiId: null,
      },
      storedTeams(engine).map((team) => ({
        ...team,
        status: TournamentTeamStatus.REGISTERED,
        seed: null,
      })),
      [],
      null,
      new Map(),
    )

    expect(registered.standings).toEqual([])
    expect(registered.groups).toEqual([])
    expect(registered.teams).toHaveLength(4)
  })

  it('should give no groups for the modes without a group stage', () => {
    const engine = tournamentOf(TournamentMode.ROUND_ROBIN, 4)

    expect(detailsOf(engine).groups).toEqual([])
  })

  it('should give the table of every group of a groups and playoffs tournament', () => {
    const start = tournamentOf(TournamentMode.GROUPS_PLAYOFFS, 8)
    const played = play(start, find(start, GROUP, 1, 0, 1).key, [1, 2], [2, 0])

    const { groups } = detailsOf(played)

    expect(groups.map((entry) => entry.group)).toEqual([1, 2])
    expect(groups.map((entry) => entry.standings.length)).toEqual([4, 4])
    const winner = find(played, GROUP, 1, 0, 1).teams[0].teamId
    expect(groups[0].standings[0]).toMatchObject({
      teamId: winner,
      place: 1,
      played: 1,
      wins: 1,
      points: 3,
    })
  })

  it('should tell the team of the logged in user', () => {
    const engine = tournamentOf(TournamentMode.SINGLE_ELIMINATION, 4)

    expect(detailsOf(engine, userOf(103)).ownTeamId).toBe(103)
    expect(detailsOf(engine, 9).ownTeamId).toBeNull()
    expect(detailsOf(engine, null).ownTeamId).toBeNull()
  })
})
