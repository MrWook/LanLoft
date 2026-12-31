import type { BrowserContext, Page } from '@playwright/test'

interface ToneWindow {
  startedTones: number
}

// Counts the tones every page of the context starts, so a test can tell how often a page chimed. Call it before
// opening the pages: it runs in each page before the app does.
export const countTones = async (context: BrowserContext) => {
  await context.addInitScript(() => {
    const window = globalThis as unknown as ToneWindow
    window.startedTones = 0
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the node below
    const { start } = OscillatorNode.prototype
    OscillatorNode.prototype.start = function (
      this: OscillatorNode,
      ...args: Parameters<OscillatorNode['start']>
    ) {
      window.startedTones += 1
      start.apply(this, args)
    }
  })
}

// The chime of apps/frontend/app/utils/playChime.ts is two tones
export const chimesOf = async (page: Page) => {
  const tones = await page.evaluate(
    () => (globalThis as unknown as ToneWindow).startedTones,
  )
  return tones / 2
}
