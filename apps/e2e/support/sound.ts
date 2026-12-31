import type { BrowserContext, Page } from '@playwright/test'

interface ToneWindow {
  startedFrequencies: number[]
}

// The first tone of the announcement chime (apps/frontend/app/utils/playChime.ts) and of the chat blip
// (apps/frontend/app/utils/playChatBlip.ts), which differ in nothing else a test could see
const chimeFrequency = 659.25
const blipFrequency = 880

// Records the frequency of every tone the pages of the context start, so a test can tell how often a page chimed or
// blipped. Call it before opening the pages: it runs in each page before the app does.
export const countTones = async (context: BrowserContext) => {
  await context.addInitScript(() => {
    const window = globalThis as unknown as ToneWindow
    window.startedFrequencies = []
    // eslint-disable-next-line @typescript-eslint/unbound-method -- called with the node below
    const { start } = OscillatorNode.prototype
    OscillatorNode.prototype.start = function (
      this: OscillatorNode,
      ...args: Parameters<OscillatorNode['start']>
    ) {
      // the sounds set the frequency before they start the node
      window.startedFrequencies.push(this.frequency.value)
      start.apply(this, args)
    }
  })
}

const countStarted = async (page: Page, frequency: number) => {
  const frequencies = await page.evaluate(
    () => (globalThis as unknown as ToneWindow).startedFrequencies,
  )
  return frequencies.filter((started) => started === frequency).length
}

// The chime is two tones, of which the first one is the one counted here
export const chimesOf = (page: Page) => countStarted(page, chimeFrequency)

// The chat blip is two tones as well, its first one is the one counted
export const blipsOf = (page: Page) => countStarted(page, blipFrequency)
