import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { diffMatches, newlyReadyKeys } from './diffMatches'
import { createMatch } from './matchKey'
import type { EngineMatch } from './types'

const { BRACKET } = TournamentMatchStage

const matchAt = (position: number, fields: Partial<EngineMatch> = {}) =>
  createMatch({
    stage: BRACKET,
    group: null,
    round: 1,
    position,
    status: TournamentMatchStatus.READY,
    teams: [
      { teamId: 1, slot: 0, score: null, rank: null },
      { teamId: 2, slot: 1, score: null, rank: null },
    ],
    ...fields,
  })

const empty = { created: [], updated: [], removedKeys: [] }

describe('diffMatches', () => {
  it('finds nothing in an unchanged list', () => {
    const matches = [matchAt(0), matchAt(1)]

    expect(diffMatches(matches, structuredClone(matches))).toEqual(empty)
  })

  it('finds nothing between two empty lists', () => {
    expect(diffMatches([], [])).toEqual(empty)
  })

  it('creates the keys only in the new list', () => {
    const kept = matchAt(0)
    const added = matchAt(1)

    expect(diffMatches([kept], [kept, added])).toEqual({
      ...empty,
      created: [added],
    })
  })

  it('removes the keys only in the old list', () => {
    const kept = matchAt(0)
    const dropped = matchAt(1)

    expect(diffMatches([kept, dropped], [kept])).toEqual({
      ...empty,
      removedKeys: [dropped.key],
    })
  })

  it('updates a match whose score changed', () => {
    const before = matchAt(0)
    const after = matchAt(0, {
      teams: [
        { teamId: 1, slot: 0, score: 3, rank: null },
        { teamId: 2, slot: 1, score: null, rank: null },
      ],
    })

    expect(diffMatches([before], [after])).toEqual({
      ...empty,
      updated: [after],
    })
  })

  it.each<[string, Partial<EngineMatch>]>([
    ['status', { status: TournamentMatchStatus.REPORTED }],
    ['isBye', { isBye: true }],
    ['nextKey', { nextKey: 'new:bracket:0:2:0' }],
    ['nextSlot', { nextSlot: 1 }],
    ['loserNextKey', { loserNextKey: 'new:losers:0:1:0' }],
    ['loserNextSlot', { loserNextSlot: 1 }],
    ['placeFrom', { placeFrom: 3 }],
    ['reportedByTeamId', { reportedByTeamId: 2 }],
    [
      'the rank of a team',
      {
        teams: [
          { teamId: 1, slot: 0, score: null, rank: 1 },
          { teamId: 2, slot: 1, score: null, rank: null },
        ],
      },
    ],
    [
      'the slot of a team',
      {
        teams: [
          { teamId: 1, slot: 1, score: null, rank: null },
          { teamId: 2, slot: 0, score: null, rank: null },
        ],
      },
    ],
    [
      'a team',
      {
        teams: [
          { teamId: 1, slot: 0, score: null, rank: null },
          { teamId: 3, slot: 1, score: null, rank: null },
        ],
      },
    ],
    [
      'the number of teams',
      { teams: [{ teamId: 1, slot: 0, score: null, rank: null }] },
    ],
  ])('updates a match whose %s changed', (_name, fields) => {
    const before = matchAt(0)
    const after = matchAt(0, fields)

    expect(diffMatches([before], [after])).toEqual({
      ...empty,
      updated: [after],
    })
  })

  it('does not update a match whose teams only came in another order', () => {
    const before = matchAt(0)
    const after = matchAt(0, { teams: [...before.teams].reverse() })

    expect(diffMatches([before], [after])).toEqual(empty)
  })

  it('reports created, updated and removed matches together', () => {
    const unchanged = matchAt(0)
    const changed = matchAt(1)
    const dropped = matchAt(2)
    const added = matchAt(3)
    const reported = { ...changed, status: TournamentMatchStatus.REPORTED }

    expect(
      diffMatches([unchanged, changed, dropped], [unchanged, reported, added]),
    ).toEqual({
      created: [added],
      updated: [reported],
      removedKeys: [dropped.key],
    })
  })
})

describe('newlyReadyKeys', () => {
  const { PENDING, READY, DONE } = TournamentMatchStatus

  it('finds the created matches that are ready', () => {
    const created = matchAt(1)
    const pending = matchAt(2, { status: PENDING })

    expect(newlyReadyKeys([], [created, pending])).toEqual([created.key])
  })

  it('finds a match that was not ready before', () => {
    const before = matchAt(0, { status: PENDING })
    const after = { ...before, status: READY }

    expect(newlyReadyKeys([before], [after])).toEqual([before.key])
  })

  it('leaves out a match that was ready already', () => {
    const match = matchAt(0)

    expect(newlyReadyKeys([match], structuredClone([match]))).toEqual([])
  })

  it('leaves out a match that is not ready now and a bye', () => {
    const done = matchAt(0, { status: DONE })
    const bye = matchAt(1, { isBye: true })

    expect(newlyReadyKeys([], [done, bye])).toEqual([])
  })
})
