import type { Page } from '@playwright/test'

interface NuxtWindow {
  useNuxtApp?: () => {
    isHydrating: boolean
    // see plugins/liveUpdates.client.ts of the frontend
    $liveUpdates?: { isConnected: { value: boolean } }
  }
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

// The pages only poll while the live updates of the backend are down, so a change shows up without a reload once
// this is connected
export const waitForLiveUpdates = async (page: Page) => {
  await page.waitForFunction(
    () =>
      (globalThis as unknown as NuxtWindow).useNuxtApp?.().$liveUpdates
        ?.isConnected.value === true,
  )
}

// The live updates are down, e.g. after the test cut the socket
export const waitForLiveUpdatesDown = async (page: Page) => {
  await page.waitForFunction(
    () =>
      (globalThis as unknown as NuxtWindow).useNuxtApp?.().$liveUpdates
        ?.isConnected.value === false,
  )
}
