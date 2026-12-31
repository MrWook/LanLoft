const UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB'] as const

// The size as the notification shows it, e.g. "3.2 GiB"
export const formatBytes = (bytes: number): string => {
  let value = Math.max(0, bytes)
  let unit = 0
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024
    unit++
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${UNITS[unit]}`
}
