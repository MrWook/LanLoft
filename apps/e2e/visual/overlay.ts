import { join } from 'node:path'
import type { Locator } from '@playwright/test'

// Vuetify fades and scales a dialog or menu in. Its transition only starts a frame after the overlay is
// shown, transparent until then, which Playwright already counts as visible and `animations: 'disabled'`
// cannot fast-forward yet. So this waits for the end: opaque and no finite animation left (spinners never end).
export const waitForOpenAnimation = async (content: Locator) => {
  await content.evaluate(async (element) => {
    // the content of the overlay is what moves, e.g. around the card of the timetable event
    const overlay = element.closest('.v-overlay__content') ?? element
    // the scrim fades in next to the content and shows through the dialog's rounded corners
    const scrim = overlay.parentElement?.querySelector('.v-overlay__scrim')
    const isAnimating = () =>
      [
        ...overlay.getAnimations({ subtree: true }),
        ...(scrim?.getAnimations() ?? []),
      ].some(
        (animation) =>
          animation.effect?.getComputedTiming().iterations !== Infinity,
      )
    while (getComputedStyle(overlay).opacity !== '1' || isAnimating()) {
      await new Promise(requestAnimationFrame)
    }
  })
}

// The card of a dialog or the list of a menu, without the page behind it, so a change of the page shows up in
// pages.spec.ts alone. On a phone's fractional pixel ratio the screenshot's edge takes in part of a pixel next to the
// dialog, which shows the page beyond the scrim, depending on how far it scrolled.
export const dialogOnly = { stylePath: join(__dirname, 'dialogOnly.css') }
