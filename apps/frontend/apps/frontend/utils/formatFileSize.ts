const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const

// A size in bytes in the largest unit below 1000, with the number format and unit names
// of the locale, e.g. "12,3 MB" in German. The units are decimal (1 kB = 1000 bytes).
export default function formatFileSize(bytes: number, locale: string) {
  let size = bytes
  let unitIndex = 0
  while (size >= 1000 && unitIndex < units.length - 1) {
    size /= 1000
    unitIndex += 1
  }

  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[unitIndex],
    unitDisplay: 'short',
    maximumFractionDigits: unitIndex === 0 ? 0 : 1,
  }).format(size)
}
