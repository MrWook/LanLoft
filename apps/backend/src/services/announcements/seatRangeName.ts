const byNaturalOrder = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true })

// The seats of a table or an area as one name: the lowest and the highest label in natural order (C1–C10), a single
// label alone, '' for none.
export const seatRangeName = (seatLabels: readonly string[]): string => {
  const sorted = [...seatLabels].sort(byNaturalOrder)
  const lowest = sorted.at(0)
  const highest = sorted.at(-1)
  if (lowest === undefined || highest === undefined) {
    return ''
  }
  return lowest === highest ? lowest : `${lowest}–${highest}`
}

// What the pickers and the pending list call a table or an area: its label, else its seats, else its id.
export const elementTargetName = (
  element: { id: number; label: string },
  seatLabels: readonly string[],
): string => {
  if (element.label !== '') {
    return element.label
  }
  const range = seatRangeName(seatLabels)
  return range === '' ? `#${element.id}` : range
}
