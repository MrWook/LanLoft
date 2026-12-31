// Every id once, smallest first: the order in which every transaction locks its rows, so two of them wait for each
// other instead of deadlocking
export default function uniqueAscending(ids: number[]): number[] {
  return [...new Set(ids)].sort((a, b) => a - b)
}
