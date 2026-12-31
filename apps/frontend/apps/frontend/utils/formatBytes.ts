const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB'] as const

// A size in bytes in the largest binary unit below 1024 (1 KiB = 1024 bytes), with the number
// format of the locale, e.g. "1,5 GiB" in German. The unit names are the same in every language.
export default function formatBytes(bytes: number, locale: string) {
  let size = bytes
  let unitIndex = 0
  while (size >= 1024 && unitIndex < units.length - 1) {
    size /= 1024
    unitIndex += 1
  }

  const number = new Intl.NumberFormat(locale, {
    maximumFractionDigits: unitIndex === 0 ? 0 : 1,
  }).format(size)
  return `${number} ${units[unitIndex]}`
}
