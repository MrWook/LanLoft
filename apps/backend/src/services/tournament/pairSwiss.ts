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

// The steps one search may take. A search that finds no draw within them gives up, so the draw of a late round of a
// big tournament never hangs; the next search allows one rematch more.
const SEARCH_STEPS = 20_000

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)

const byRank = (a: SwissTeam, b: SwissTeam) =>
  b.halfPoints - a.halfPoints || a.seed - b.seed || a.id - b.id

// The lowest ranked team without a bye sits the round out, or the lowest of all once every team had one
const pickBye = (ranked: readonly SwissTeam[]): SwissTeam | undefined =>
  ranked.findLast((team) => !team.hadBye) ?? ranked.at(-1)

// Pairs the highest unpaired team with the nearest lower team it may meet, depth first, and backs out when the teams
// left can't be paired. A rematch is allowed up to the budget; the candidates are tried in rank order, so the first
// draw found keeps every gap as small as it can. Null when no draw is found within the budget and the steps.
const search = (
  ranked: readonly SwissTeam[],
  met: ReadonlySet<string>,
  rematches: number,
): [number, number][] | null => {
  const isPaired = ranked.map(() => false)
  const pairs: [number, number][] = []
  const budget = { steps: 0 }

  const pairFrom = (remainingRematches: number): boolean => {
    const first = isPaired.indexOf(false)

    if (first === -1) {
      return true
    }

    isPaired[first] = true

    for (let index = first + 1; index < ranked.length; index += 1) {
      budget.steps += 1

      if (budget.steps > SEARCH_STEPS) {
        break
      }

      if (isPaired[index]) {
        continue
      }

      const isRematch = met.has(pairKey(ranked[first].id, ranked[index].id))

      if (isRematch && remainingRematches === 0) {
        continue
      }

      isPaired[index] = true
      pairs.push([ranked[first].id, ranked[index].id])

      if (pairFrom(remainingRematches - (isRematch ? 1 : 0))) {
        return true
      }

      pairs.pop()
      isPaired[index] = false
    }

    isPaired[first] = false

    return false
  }

  return pairFrom(rematches) ? pairs : null
}

// The draw of the next Swiss round: the teams by points, then seed; an odd count gives the bye first, then the rest is
// paired top-down without a rematch. When that is impossible, the fewest rematches are allowed, each with the
// smallest gap the search finds. The result depends on the teams and the history only, not on their order.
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
    const pairs = search(playing, met, rematches)

    if (pairs) {
      return { pairs, byeTeamId }
    }
  }

  // Every search ran out of steps: the neighbours in rank order meet, rematches or not
  const pairs: [number, number][] = []

  for (let index = 0; index + 1 < playing.length; index += 2) {
    pairs.push([playing[index].id, playing[index + 1].id])
  }

  return { pairs, byeTeamId }
}
