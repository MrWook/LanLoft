import { expect, type Page, test } from '@playwright/test'
import { waitForHydration } from '../support/nuxt'
import { visual } from './env'
import { routeServerTime } from './serverTime'

// The overlays are laid over the picture of the stream, so they are transparent. A checkered background shows
// where they are, and a change of it would show in the shots. Seeded tournament 1 is a running single elimination
// one, tournament 4 a running round robin one.
const checkered = `
  html.overlay-html {
    background-color: #fff !important;
    background-image:
      linear-gradient(45deg, #bbb 25%, transparent 25%, transparent 75%, #bbb 75%),
      linear-gradient(45deg, #bbb 25%, transparent 25%, transparent 75%, #bbb 75%) !important;
    background-size: 32px 32px !important;
    background-position: 0 0, 16px 16px !important;
  }
`

// An overlay that counts with the server's time waits until the browser got it as of the fixed clock.
const openOverlay = async (
  page: Page,
  path: string,
  followsServerTime = false,
): Promise<void> => {
  await page.clock.setFixedTime(visual.fixedTime)
  await page.setViewportSize({ width: 1920, height: 1080 })
  const serverTime = await (followsServerTime
    ? routeServerTime(page)
    : Promise.resolve(null))
  await page.goto(path)
  await waitForHydration(page)
  await serverTime?.synced
  await page.addStyleTag({ content: checkered })
}

test('the match of a tournament on stream looks as before', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a scene of the stream is 1920 by 1080')
  await openOverlay(page, '/overlay/tournaments/1')

  await expect(page.getByTestId('overlay-match')).toBeVisible()
  await expect(page).toHaveScreenshot(['overlay', 'tournament-match.png'])
})

test('the bracket of a tournament on stream looks as before', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a scene of the stream is 1920 by 1080')
  await openOverlay(page, '/overlay/tournaments/1?view=bracket')

  await expect(page.getByTestId('overlay-bracket')).toBeVisible()
  await expect(page).toHaveScreenshot(['overlay', 'tournament-bracket.png'])
})

test('the standings of a tournament on stream look as before', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a scene of the stream is 1920 by 1080')
  await openOverlay(page, '/overlay/tournaments/4?view=standings')

  await expect(page.getByTestId('overlay-standings')).toBeVisible()
  await expect(page).toHaveScreenshot(['overlay', 'tournament-standings.png'])
})

test('now and next on stream look as before', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a scene of the stream is 1920 by 1080')
  await openOverlay(page, '/overlay/now-next', true)

  await expect(page.getByTestId('screen-now').first()).toBeVisible()
  await expect(page).toHaveScreenshot(['overlay', 'now-next.png'])
})

test('the ticker of the announcements looks as before', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a scene of the stream is 1920 by 1080')
  await openOverlay(page, '/overlay/announcements', true)

  await expect(page.getByTestId('overlay-ticker').first()).toBeVisible()
  // the animation stands still at its start, so the shot is the same every time
  await expect(page).toHaveScreenshot(['overlay', 'announcements.png'], {
    animations: 'disabled',
  })
})
