import { expect, test } from '@playwright/test'
import { waitForHydration } from '../../support/nuxt'

interface LayoutShiftEntry extends PerformanceEntry {
  value: number
  hadRecentInput: boolean
}

interface LayoutShiftWindow {
  layoutShift: number
}

// The server renders without knowing the viewport, Vuetify measures it after hydration.
// The page must not jump once it did, on either side of Vuetify's lg breakpoint (1145px)
// where the sidebar switches between permanent and temporary.
const viewports = [
  // Lighthouse's desktop preset, shows the sidebar next to the content
  { name: 'desktop', width: 1350, height: 940 },
  // just above the breakpoint, a laptop with a scaled display
  { name: 'small desktop', width: 1200, height: 800 },
  // below the breakpoint, e.g. a browser window with docked devtools
  { name: 'narrow desktop', width: 975, height: 940 },
  { name: 'phone', width: 390, height: 844 },
]

for (const viewport of viewports) {
  test(`the home page keeps its layout while loading on a ${viewport.name} screen`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport)
    await page.addInitScript(() => {
      const shiftWindow = window as unknown as LayoutShiftWindow
      shiftWindow.layoutShift = 0
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as LayoutShiftEntry[]) {
          if (!entry.hadRecentInput) {
            shiftWindow.layoutShift += entry.value
          }
        }
      }).observe({ type: 'layout-shift', buffered: true })
    })

    await page.goto('/')
    await waitForHydration(page)
    // Shifts are reported with the frame that paints them, and transitions
    // they start (e.g. the sidebar sliding in) keep shifting until they end
    await page.evaluate(async () => {
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      )
      await Promise.all(
        document
          .getAnimations()
          .filter((animation) => animation instanceof CSSTransition)
          .map((transition) => transition.finished.catch(() => undefined)),
      )
    })

    const layoutShift = await page.evaluate(
      () => (window as unknown as LayoutShiftWindow).layoutShift,
    )
    expect(layoutShift).toBeLessThan(0.01)
  })
}
