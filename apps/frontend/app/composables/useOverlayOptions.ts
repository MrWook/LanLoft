export type OverlayTheme = 'light' | 'dark'

const minScale = 0.5
const maxScale = 3
const accentPattern = /^[0-9a-fA-F]{6}$/

// The first value of a query parameter, a repeated one has several
const firstValue = (value: unknown): string | null => {
  const single: unknown = Array.isArray(value) ? value.at(0) : value
  return typeof single === 'string' ? single : null
}

// What the person who sets up the stream picks in the address of an overlay: ?scale=1.5&theme=dark&accent=ff8800. The
// address is typed by hand, so whatever does not fit falls back instead of breaking the overlay.
//
// The theme is the one of the app (dark, the default) or its light counterpart for a bright scene.
export default function useOverlayOptions() {
  const route = useRoute()

  const scale = computed(() => {
    const text = firstValue(route.query.scale)
    const parsed = text === null || text.trim() === '' ? NaN : Number(text)
    if (!Number.isFinite(parsed)) {
      return 1
    }
    return Math.min(maxScale, Math.max(minScale, parsed))
  })

  const theme = computed<OverlayTheme>(() =>
    firstValue(route.query.theme) === 'light' ? 'light' : 'dark',
  )

  // a hex color without the hash, null keeps the primary color of the theme
  const accent = computed(() => {
    const text = firstValue(route.query.accent)
    return text !== null && accentPattern.test(text) ? `#${text}` : null
  })

  return { scale, theme, accent }
}
