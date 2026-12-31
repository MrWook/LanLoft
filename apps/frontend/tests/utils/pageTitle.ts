import { toValue } from 'vue'
import { vi } from 'vitest'

// The title the page handed to useHead last, read the way Unhead reads it: a computed title follows a switch of the
// language, a plain string would keep the one of the first render
export const pageTitle = (): unknown => {
  const input = vi.mocked(useHead).mock.lastCall?.[0]
  const head = toValue(input)
  return head ? toValue(head.title) : undefined
}
