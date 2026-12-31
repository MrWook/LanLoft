import { describe, expect, it } from 'vitest'
import { pairSwiss, type SwissTeam } from './pairSwiss'

// Team id = seed, so team 1 is the best seed
const team = (id: number, halfPoints: number, hadBye = false): SwissTeam => ({
  id,
  halfPoints,
  seed: id,
  hadBye,
})

const keyOf = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

describe('pairSwiss', () => {
  it('pairs by points top-down', () => {
    const result = pairSwiss(
      [team(1, 0), team(2, 2), team(3, 2), team(4, 0)],
      [],
    )

    expect(result).toEqual({
      pairs: [
        [2, 3],
        [1, 4],
      ],
      byeTeamId: null,
    })
  })

  it('avoids a rematch', () => {
    const result = pairSwiss(
      [team(1, 0), team(2, 2), team(3, 2), team(4, 0)],
      [
        [2, 3],
        [1, 4],
      ],
    )

    expect(result).toEqual({
      pairs: [
        [2, 1],
        [3, 4],
      ],
      byeTeamId: null,
    })
  })

  it('looks further down when the nearest pairing leaves a rematch behind', () => {
    // 1-2 is free, but would leave 3 and 4, who met already
    const result = pairSwiss(
      [team(1, 4), team(2, 4), team(3, 0), team(4, 0)],
      [[3, 4]],
    )

    expect(result.pairs).toEqual([
      [1, 3],
      [2, 4],
    ])
  })

  it('gives the bye to the lowest team without one', () => {
    const result = pairSwiss(
      [team(1, 2), team(2, 2), team(3, 0), team(4, 0), team(5, 0, true)],
      [],
    )

    expect(result.byeTeamId).toBe(4)
    expect(result.pairs).toEqual([
      [1, 2],
      [3, 5],
    ])
  })

  it('gives the bye to the lowest team when every team had one', () => {
    const result = pairSwiss(
      [team(1, 2, true), team(2, 2, true), team(3, 0, true)],
      [],
    )

    expect(result).toEqual({ pairs: [[1, 2]], byeTeamId: 3 })
  })

  it('falls back to the smallest gap when a rematch is unavoidable', () => {
    // team 1 met everybody, so it plays the nearest team again, while 3 and 4 still meet for the first time
    const result = pairSwiss(
      [team(1, 4), team(2, 2), team(3, 2), team(4, 0)],
      [
        [1, 2],
        [1, 3],
        [1, 4],
        [2, 3],
      ],
    )

    expect(result).toEqual({
      pairs: [
        [1, 2],
        [3, 4],
      ],
      byeTeamId: null,
    })
  })

  it('gives an unavoidable rematch to the teams with the smallest points gap', () => {
    // Every draw has one rematch: 2-3 is level on points, 2-4 and 3-4 are two points apart
    const result = pairSwiss(
      [team(1, 4), team(2, 2), team(3, 2), team(4, 0)],
      [
        [2, 3],
        [2, 4],
        [3, 4],
      ],
    )

    expect(result).toEqual({
      pairs: [
        [1, 4],
        [2, 3],
      ],
      byeTeamId: null,
    })
  })

  it('pairs two teams that met already rather than none', () => {
    expect(pairSwiss([team(1, 2), team(2, 0)], [[1, 2]])).toEqual({
      pairs: [[1, 2]],
      byeTeamId: null,
    })
  })

  it('is deterministic', () => {
    const teams = Array.from({ length: 17 }, (_, index) =>
      team(index + 1, (index * 7) % 5, index % 4 === 0),
    )
    const history: [number, number][] = [
      [1, 2],
      [3, 4],
      [5, 6],
      [7, 8],
      [2, 9],
    ]
    const first = pairSwiss(teams, history)

    expect(pairSwiss([...teams].reverse(), history)).toEqual(first)
    expect(pairSwiss(teams, [...history].reverse())).toEqual(first)
  })

  it('pairs 64 teams without a rematch in a late round', () => {
    // Six rounds of a seeded round robin's circle as the history, everybody on the same points
    const ids = Array.from({ length: 64 }, (_, index) => index + 1)
    const history: [number, number][] = []
    let circle = [...ids]

    for (let round = 0; round < 6; round += 1) {
      for (let index = 0; index < 32; index += 1) {
        history.push([circle[index], circle[63 - index]])
      }
      circle = [circle[0], circle[63], ...circle.slice(1, 63)]
    }

    const met = new Set(history.map(([a, b]) => keyOf(a, b)))
    const result = pairSwiss(
      ids.map((id) => team(id, 6)),
      history,
    )

    expect(result.pairs).toHaveLength(32)
    expect(result.pairs.some(([a, b]) => met.has(keyOf(a, b)))).toBe(false)
    expect(new Set(result.pairs.flat()).size).toBe(64)
  })

  it('plays 20 rounds of 32 teams without a rematch', () => {
    // The results come from a fixed pseudo-random sequence, so every run plays the same tournament. A draw that has to
    // look deep for a draw without rematches must still find it.
    const halves = new Map<number, number>()
    const history: [number, number][] = []
    const met = new Set<string>()
    const rematches: string[] = []
    const random = { state: 9 }
    const next = () => {
      random.state = (random.state * 1103515245 + 12345) % 2147483648

      return random.state / 2147483648
    }

    for (let round = 1; round <= 20; round += 1) {
      const { pairs } = pairSwiss(
        Array.from({ length: 32 }, (_, index) =>
          team(index + 1, halves.get(index + 1) ?? 0),
        ),
        history,
      )

      for (const [a, b] of pairs) {
        if (met.has(keyOf(a, b))) {
          rematches.push(`${round}: ${keyOf(a, b)}`)
        }
        met.add(keyOf(a, b))
        history.push([a, b])

        const roll = next()

        if (roll < 0.1) {
          halves.set(a, (halves.get(a) ?? 0) + 1)
          halves.set(b, (halves.get(b) ?? 0) + 1)
        } else {
          const winner = roll < 0.55 ? a : b
          halves.set(winner, (halves.get(winner) ?? 0) + 2)
        }
      }
    }

    expect(rematches).toEqual([])
  })
})
