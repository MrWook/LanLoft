// The hall is typed in meters and the elements in centimeters, the plan keeps whole centimeters

// null for anything but meters with at most one decimal, e.g. 19.6
export function parseMeters(value: string | number): number | null {
  const text = String(value).trim()
  return /^\d+(\.\d)?$/.test(text) ? Number(text) : null
}

export function toCentimeters(meters: number): number {
  return Math.round(meters * 100)
}

// null for anything but a whole number, e.g. centimeters or a count of chairs
export function parseWholeNumber(value: string | number): number | null {
  const text = String(value).trim()
  return /^\d+$/.test(text) ? Number(text) : null
}
