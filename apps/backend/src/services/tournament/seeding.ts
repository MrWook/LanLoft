// Deals the items over the bins back and forth: the first row left to right, the second right to left, and so on.
// Seeds dealt like this give every bin one strong and one weak team.
export const snakeDeal = <T>(items: T[], bins: number): T[][] => {
  const dealt: T[][] = Array.from({ length: bins }, () => [])

  items.forEach((item, index) => {
    const row = Math.floor(index / bins)
    const column = index % bins

    dealt[row % 2 === 0 ? column : bins - 1 - column].push(item)
  })

  return dealt
}

// For every bracket position the strength index of the first round match placed there (strength 0 is the match
// holding seed 1), so that the strongest matches only meet in the late rounds. matchCount is a power of branching.
export const bracketOrder = (
  matchCount: number,
  branching: number,
): number[] => {
  if (matchCount === 1) {
    return [0]
  }

  const previousCount = matchCount / branching

  return bracketOrder(previousCount, branching).flatMap((strength) =>
    Array.from({ length: branching }, (_, child) =>
      child % 2 === 0
        ? child * previousCount + strength
        : (child + 1) * previousCount - 1 - strength,
    ),
  )
}
