// A team as the draw of a Swiss round sees it: its points in halves (a win 2, a draw 1), its seed (1 is the best) and
// whether it already had a bye
export interface SwissTeam {
  id: number
  halfPoints: number
  seed: number
  hadBye: boolean
}

export interface SwissDraw {
  // Higher ranked team first
  pairs: [number, number][]
  byeTeamId: number | null
}

// The states one search may visit. A search that finds no draw within them gives up, so the draw of a late round of a
// big tournament never hangs; the next search allows one rematch more.
const SEARCH_STEPS = 100_000

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

const byRank = (a: SwissTeam, b: SwissTeam) =>
  b.halfPoints - a.halfPoints || a.seed - b.seed || a.id - b.id

// The lowest ranked team without a bye sits the round out, or the lowest of all once every team had one
const pickBye = (ranked: readonly SwissTeam[]): SwissTeam | undefined =>
  ranked.findLast((team) => !team.hadBye) ?? ranked.at(-1)

// A draw of the teams left, with the points gaps of its rematches added up (in halves)
interface Draw {
  gap: number
  pairs: [number, number][]
}

type SearchResult =
  { status: 'found'; draw: Draw } | { status: 'none' } | { status: 'exhausted' }

// Pairs the highest unpaired team with a lower team it may meet, depth first, with up to the given rematches. The
// candidates are tried in rank order and a draw without rematches is taken as soon as it is found, so it keeps every
// gap as small as it can. Once rematches are needed, the search goes on to the draw whose rematches have the smallest
// points gap, the earlier one on a tie. A set of unpaired teams that can't be paired is remembered, and a set in which
// more teams have met every other one than the rematches left can cover is given up at once, so a search either
// finds the draw or proves there is none, unless it runs out of steps.
const search = (
  ranked: readonly SwissTeam[],
  met: ReadonlySet<string>,
  rematches: number,
): SearchResult => {
  const isPaired = ranked.map(() => false)
  const hasMet = (a: number, b: number) =>
    met.has(pairKey(ranked[a].id, ranked[b].id))
  const known = new Map<string, Draw | null>()
  const budget = { steps: 0, isExhausted: false }

  // Every unpaired team that met each other unpaired team needs a rematch, and a rematch covers two of them at most
  const isHopeless = (remainingRematches: number) => {
    let stuck = 0

    for (let index = 0; index < ranked.length; index += 1) {
      const canMeetNew =
        isPaired[index] ||
        ranked.some(
          (_, other) =>
            other !== index && !isPaired[other] && !hasMet(index, other),
        )

      if (!canMeetNew) {
        stuck += 1
      }
    }

    return stuck > 2 * remainingRematches
  }

  const bestFrom = (remainingRematches: number): Draw | null => {
    const first = isPaired.indexOf(false)

    if (first === -1) {
      return { gap: 0, pairs: [] }
    }

    const key = `${isPaired.map((isTaken) => (isTaken ? 1 : 0)).join('')}|${remainingRematches}`

    if (known.has(key)) {
      return known.get(key) ?? null
    }

    budget.steps += 1

    if (budget.steps > SEARCH_STEPS) {
      budget.isExhausted = true

      return null
    }

    if (isHopeless(remainingRematches)) {
      known.set(key, null)

      return null
    }

    isPaired[first] = true

    let best: Draw | null = null

    for (let index = first + 1; index < ranked.length; index += 1) {
      if (isPaired[index]) {
        continue
      }

      const isRematch = hasMet(first, index)

      if (isRematch && remainingRematches === 0) {
        continue
      }

      const gap = isRematch
        ? Math.abs(ranked[first].halfPoints - ranked[index].halfPoints)
        : 0

      // The rest can only add to the gap, and an equal gap keeps the earlier draw
      if (best && gap >= best.gap) {
        continue
      }

      isPaired[index] = true

      const rest = bestFrom(remainingRematches - (isRematch ? 1 : 0))

      isPaired[index] = false

      if (budget.isExhausted) {
        break
      }

      if (rest && (!best || gap + rest.gap < best.gap)) {
        best = {
          gap: gap + rest.gap,
          pairs: [[ranked[first].id, ranked[index].id], ...rest.pairs],
        }

        if (best.gap === 0) {
          break
        }
      }
    }

    isPaired[first] = false

    if (!budget.isExhausted) {
      known.set(key, best)
    }

    return best
  }

  const draw = bestFrom(rematches)

  if (budget.isExhausted) {
    return { status: 'exhausted' }
  }

  return draw ? { status: 'found', draw } : { status: 'none' }
}

// The draw of the next Swiss round: the teams by points, then seed; an odd count gives the bye first, then the rest is
// paired top-down without a rematch. When that is impossible, the fewest rematches are allowed, and among those draws
// the one whose rematches have the smallest points gap. The result depends on the teams and the history only, not on
// their order.
export const pairSwiss = (
  teams: readonly SwissTeam[],
  history: readonly (readonly [number, number])[],
): SwissDraw => {
  const ranked = [...teams].sort(byRank)
  const bye = ranked.length % 2 === 1 ? pickBye(ranked) : undefined
  const playing = ranked.filter((team) => team !== bye)
  const met = new Set(history.map(([a, b]) => pairKey(a, b)))
  const byeTeamId = bye?.id ?? null

  for (let rematches = 0; rematches <= playing.length / 2; rematches += 1) {
    const result = search(playing, met, rematches)

    if (result.status === 'found') {
      return { pairs: result.draw.pairs, byeTeamId }
    }
  }

  // Every search ran out of steps: the neighbours in rank order meet, rematches or not
  const pairs: [number, number][] = []

  for (let index = 0; index + 1 < playing.length; index += 2) {
    pairs.push([playing[index].id, playing[index + 1].id])
  }

  return { pairs, byeTeamId }
}
