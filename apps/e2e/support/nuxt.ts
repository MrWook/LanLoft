import type { Page } from '@playwright/test'

interface NuxtWindow {
  useNuxtApp?: () => { isHydrating: boolean }
}

// The SSR markup is visible before Vue has attached its event handlers, so clicks before hydration get lost.
// Nuxt exposes `window.useNuxtApp` on the client in dev and production builds.
export const waitForHydration = async (page: Page) => {
  await page.waitForFunction(
    () =>
      (globalThis as unknown as NuxtWindow).useNuxtApp?.().isHydrating ===
      false,
  )
}
