import { describe, expect, it } from 'vitest'
import {
  TournamentMatchStage,
  TournamentMatchStatus,
} from '@repo/shared/src/api/gaming/tournaments/tournamentTypes'
import { generateSwiss } from './generateSwiss'
import { newMatchKey } from './matchKey'
import type { EngineMatch } from './types'

const teamsBySlot = (match: EngineMatch) =>
  [...match.teams].sort((a, b) => a.slot - b.slot).map((team) => team.teamId)

describe('generateSwiss', () => {
  it('pairs round 1 by seed', () => {
    const matches = generateSwiss([101, 102, 103, 104, 105, 106])

    expect(matches.map(teamsBySlot)).toEqual([
      [101, 104],
      [102, 105],
      [103, 106],
    ])
    expect(
      matches.every(
        (match) =>
          match.stage === TournamentMatchStage.ROUND &&
          match.group === null &&
          match.round === 1 &&
          match.status === TournamentMatchStatus.PENDING &&
          !match.isBye,
      ),
    ).toBe(true)
    expect(matches.map((match) => match.key)).toEqual(
      [0, 1, 2].map((position) =>
        newMatchKey(TournamentMatchStage.ROUND, null, 1, position),
      ),
    )
  })

  it('gives the bye of an odd count to the lowest seed, done and won', () => {
    const matches = generateSwiss([101, 102, 103, 104, 105])
    const bye = matches.at(-1)

    expect(matches.slice(0, -1).map(teamsBySlot)).toEqual([
      [101, 103],
      [102, 104],
    ])
    expect(bye).toMatchObject({
      key: newMatchKey(TournamentMatchStage.ROUND, null, 1, 2),
      stage: TournamentMatchStage.ROUND,
      round: 1,
      status: TournamentMatchStatus.DONE,
      isBye: true,
      teams: [{ teamId: 105, slot: 0, score: null, rank: 1 }],
    })
  })

  it('creates round 1 only', () => {
    expect(
      new Set(generateSwiss([101, 102, 103, 104]).map((match) => match.round)),
    ).toEqual(new Set([1]))
  })
})
