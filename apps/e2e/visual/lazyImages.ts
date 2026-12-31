import type { Page } from '@playwright/test'

// VImg loads its image only once it is scrolled into view, which the full page screenshot does not do. It notices that
// it is in view only with the next frame, so each one stays in view until then: the last image of a page would
// otherwise be scrolled out again before it noticed, and show up in some screenshots and not in others.
export const loadLazyImages = async (page: Page) => {
  for (const image of await page.locator('.v-img').all()) {
    await image.scrollIntoViewIfNeeded()
    await page.evaluate(
      () =>
        new Promise((resolve) => {
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        }),
    )
  }
  await page.waitForFunction(() =>
    [...document.images].every((image) => image.complete),
  )
  await page.evaluate(() => {
    window.scrollTo(0, 0)
  })
}
