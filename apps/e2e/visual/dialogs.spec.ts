import { expect, test, type Locator, type Page } from '@playwright/test'
import de from '../support/i18n'
import { waitForHydration } from '../support/nuxt'
import { widgetByTitle } from '../support/vuetify'
import { visual } from './env'
import { pollCard } from '../support/poll'
import { openPollPage, unvotedPoll, votedPoll } from './pollPage'

// Every dialog as the admin sees it, opened on its page. The content is the seed plus
// apps/backend/tests/visual/seedExampleData.ts. Only the dialog is compared, so a change of
// the page behind it shows up in pages.spec.ts alone.
interface Dialog {
  name: string
  path: string
  // opens the dialog and returns it once its content is loaded
  open: (page: Page) => Promise<Locator>
}

// a game information, a game server and an event of the seed and seedExampleData.ts
const gameInformation = 'Battlefield 1942'
const serverGame = 'Counter-Strike: Source'
const timetableEvent = 'Counter-Strike: Source Turnier'
// two seeded games that can be merged: one has only a GameDig id, the other only an ETI id
const mergeableGames = ['Abiotic Factor', '8-Bit Armies']

const rowWithCell = (page: Page, cell: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: cell, exact: true }) })

// Vuetify fades and scales a dialog or menu in. Its transition only starts a frame after the overlay is
// shown, transparent until then, which Playwright already counts as visible and `animations: 'disabled'`
// cannot fast-forward yet. So this waits for the end: opaque and no finite animation left (spinners never end).
const waitForOpenAnimation = async (content: Locator) => {
  await content.evaluate(async (element) => {
    // the content of the overlay is what moves, e.g. around the card of the timetable event
    const overlay = element.closest('.v-overlay__content') ?? element
    const isAnimating = () =>
      overlay
        .getAnimations({ subtree: true })
        .some(
          (animation) =>
            animation.effect?.getComputedTiming().iterations !== Infinity,
        )
    while (getComputedStyle(overlay).opacity !== '1' || isAnimating()) {
      await new Promise(requestAnimationFrame)
    }
  })
}

// The card of the dialog, without the scrim and the page behind it
const openDialog = async (page: Page, opener: Locator) => {
  await opener.click()
  const dialog = page.getByRole('dialog').locator('.v-overlay__content')
  await expect(dialog).toBeVisible()
  await waitForOpenAnimation(dialog)
  return dialog
}

// The dialog of a game information loads the games for its box art select once it opens
const openGameInformationDialog = async (page: Page, opener: Locator) => {
  const games = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/admin/games',
  )
  const dialog = await openDialog(page, opener)
  await games
  return dialog
}

const openTimetableEvent = async (page: Page) => {
  await page.getByText(timetableEvent, { exact: true }).first().click()
  const details = widgetByTitle(page, timetableEvent)
  await expect(details).toBeVisible()
  await waitForOpenAnimation(details)
  return details
}

const dialogs: Dialog[] = [
  {
    name: 'feedback',
    path: '/',
    open: (page) =>
      openDialog(
        page,
        page
          .getByTestId('layout-header')
          .getByRole('button', { name: de.feedback.feedback }),
      ),
  },
  {
    name: 'announcement-add',
    path: '/',
    open: (page) =>
      openDialog(
        page,
        page.getByTestId('home-announcements').getByTestId('dialog-open-add'),
      ),
  },
  {
    name: 'confirm-delete',
    path: '/general/rules',
    open: (page) => openDialog(page, page.getByTestId('button-delete').first()),
  },
  {
    name: 'confirm-merge',
    path: '/admin/games',
    open: async (page) => {
      for (const game of mergeableGames) {
        await rowWithCell(page, game).getByRole('checkbox').check()
      }
      return openDialog(
        page,
        page.getByRole('button', { name: de.pages.gamesAdmin.merge.action }),
      )
    },
  },
  {
    name: 'games-update-data',
    path: '/admin/games',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'rule-add',
    path: '/general/rules',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'rule-edit',
    path: '/general/rules',
    open: (page) => openDialog(page, page.getByTestId('button-edit').first()),
  },
  {
    name: 'game-information-add',
    path: '/gaming/gameInformation',
    open: (page) =>
      openGameInformationDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'game-information-edit',
    path: '/gaming/gameInformation',
    open: async (page) => {
      const dialog = await openGameInformationDialog(
        page,
        page
          .getByTestId('layout-widget-list-entry')
          .filter({ hasText: gameInformation })
          .getByTestId('button-edit'),
      )
      // the name is loaded with the details of the game information
      await expect(dialog.getByLabel(de.pages.games.dialog.name)).toHaveValue(
        gameInformation,
      )
      return dialog
    },
  },
  {
    name: 'server-add',
    path: '/gaming/server',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'server-edit',
    path: '/gaming/server',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        widgetByTitle(page, serverGame).getByTestId('button-edit'),
      )
      // the select and the preview name the game once the games are loaded
      await expect(dialog).toContainText(serverGame)
      return dialog
    },
  },
  {
    name: 'timetable-event-add',
    path: '/gaming/timetable',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'timetable-event-details',
    path: '/gaming/timetable',
    open: openTimetableEvent,
  },
  {
    name: 'timetable-event-edit',
    path: '/gaming/timetable',
    open: async (page) => {
      const details = await openTimetableEvent(page)
      return openDialog(page, details.getByTestId('button-edit'))
    },
  },
  {
    name: 'download-add',
    path: '/general/downloads',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'poll-add',
    path: '/general/poll',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    // somebody voted, so it can no longer switch between single and multiple choice
    name: 'poll-edit',
    path: '/general/poll',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        pollCard(page, votedPoll).getByTestId('button-edit'),
      )
      await expect(dialog.getByLabel(de.pages.poll.dialog.title)).toHaveValue(
        votedPoll,
      )
      return dialog
    },
  },
  {
    // only an open poll can be closed, which the page shows with the list of pollPage.ts
    name: 'poll-close',
    path: '/',
    open: async (page) => {
      await openPollPage(page)
      return openDialog(
        page,
        pollCard(page, unvotedPoll).getByTestId('button-close-poll'),
      )
    },
  },
  {
    name: 'user-add',
    path: '/admin/users',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'user-edit',
    path: '/admin/users',
    open: (page) =>
      openDialog(page, rowWithCell(page, 'anna').getByTestId('button-edit')),
  },
]

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

for (const { name, path, open } of dialogs) {
  test(`the ${name} dialog looks as before`, async ({ page }) => {
    await page.goto(path)
    await waitForHydration(page)

    const dialog = await open(page)

    await expect(dialog).toHaveScreenshot(`dialog-${name}.png`)
  })
}

test.describe('logged out', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the login dialog looks as before', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)

    const dialog = await openDialog(
      page,
      page
        .getByTestId('layout-header')
        .getByRole('button', { name: de.login.login }),
    )

    await expect(dialog).toHaveScreenshot('dialog-login.png')
  })
})
