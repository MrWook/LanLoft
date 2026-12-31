import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import de from '../support/i18n'
import { waitForHydration } from '../support/nuxt'
import { widgetByTitle } from '../support/vuetify'
import { visual } from './env'
import { pollCard } from '../support/poll'
import { openPollPage, unvotedPoll, votedPoll } from './pollPage'
import { tournamentMatch } from '../support/tournaments'
import { offerCard, queueOrder, scanCard } from '../support/orders'

// Every dialog as the admin sees it, opened on its page. The content is the seed plus
// apps/backend/tests/visual/seedExampleData.ts. Only the dialog is compared, so a change of
// the page behind it shows up in pages.spec.ts alone.
interface Dialog {
  name: string
  path: string
  // opens the dialog and returns it once its content is loaded, on a phone (the mobile project) too
  open: (page: Page, isMobile: boolean) => Promise<Locator>
  // why the dialog does not exist on a phone
  skipOnMobile?: string
}

// a game information, a game server and an event of the seed and seedExampleData.ts
const gameInformation = 'Battlefield 1942'
const serverGame = 'Counter-Strike: Source'
const timetableEvent = 'Counter-Strike: Source Turnier'
// two seeded games that can be merged: one has only a GameDig id, the other only an ETI id
const mergeableGames = ['Abiotic Factor', '8-Bit Armies']
// The tournaments of seedExampleData.ts: the first one runs, the admin plays the semi-final anna reported and is no
// member of the other one, which waits for its result. The sixth one takes sign-ups.
const runningTournament = '/gaming/tournaments/1'
const reportedMatch = ['Headshot Hamster', 'Kellerkinder'] as const
const readyMatch = [
  'Mate & Moral',
  'Die Unaufhaltsamen Wochenendkrieger',
] as const
const openTournament = '/gaming/tournaments/6'
// a game search of seedExampleData.ts, the full one of ben and troll
const removedGameSearch = 'Rocket League'
const openTournamentName = 'Unreal Tournament 2004 – Capture the Flag 2on2'
// the shop of seedExampleData.ts: an item and a bundle of the catalog, and anna's open order in the counter's queue
const orderItem = 'Club-Mate'
const orderBundle = 'Pizza-Menü'
const rejectedOrderNote = 'Ohne Basilikum'
// the payment method of seedExampleData.ts that pays from the balance, and a card nobody holds
const balanceMethod = 'Guthaben'
const unknownCardUid = '04B33C2D'
// the admin's own post, which they can edit, and orga's free thing to lend, of the board of seedExampleData.ts
const ownBoardPost = 'Netzwerkkabel 10 m'
const lendableBoardPost = 'Ersatzmaus'
// a running shift of the rota of seedExampleData.ts, with a note
const dutyShift = 'Bar'

// A row of the table, or on a phone the card that replaces it (DataTableCards.vue), which has no cells
const rowWithCell = (page: Page, cell: string) =>
  page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: cell, exact: true }) })
    .or(
      page
        .getByTestId('data-table-card')
        .filter({ has: page.getByText(cell, { exact: true }) }),
    )
    .filter({ visible: true })

// Vuetify fades and scales a dialog or menu in. Its transition only starts a frame after the overlay is
// shown, transparent until then, which Playwright already counts as visible and `animations: 'disabled'`
// cannot fast-forward yet. So this waits for the end: opaque and no finite animation left (spinners never end).
const waitForOpenAnimation = async (content: Locator) => {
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

// The card of the dialog, without the page behind it, so a change of the page shows up in pages.spec.ts alone. On a
// phone's fractional pixel ratio the screenshot's edge takes in part of a pixel next to the dialog, which shows the
// page beyond the scrim, depending on how far it scrolled.
const dialogOnly = { stylePath: join(__dirname, 'dialogOnly.css') }

const openDialog = async (page: Page, opener: Locator) => {
  await opener.click()
  const dialog = page.getByRole('dialog').locator('.v-overlay__content')
  await expect(dialog).toBeVisible()
  await waitForOpenAnimation(dialog)
  return dialog
}

// A dialog that loads a list for its select once it opens, e.g. the games, is ready when the list is there
const openDialogLoading = async (
  page: Page,
  opener: Locator,
  apiPath: string,
) => {
  const list = page.waitForResponse(
    (response) => new URL(response.url()).pathname === apiPath,
  )
  const dialog = await openDialog(page, opener)
  await list
  return dialog
}

// The board loads its posts in the browser, once hydrated. A post's widget carries the test id board-post in place of
// layout-widget, so it is found by its header text here instead of through widgetByTitle
const boardPost = async (page: Page, title: string) => {
  const post = page.getByTestId('board-post').filter({
    has: page.getByTestId('widget-header-text').getByText(title, {
      exact: true,
    }),
  })
  await expect(post).toBeVisible()
  return post
}

// The dialogs of a game information and of a tournament load the games for their game select
const openGamesDialog = (page: Page, opener: Locator) =>
  openDialogLoading(page, opener, '/api/admin/games')

// An admin's dialog of a match loads the game servers to pick the match's one from. The card of the match is below
// the dialog, so the mouse leaves it: a field under the mouse would show as hovered, wherever the bracket put the card.
const openMatchDialog = async (
  page: Page,
  teams: readonly [string, string],
) => {
  const dialog = await openDialogLoading(
    page,
    tournamentMatch(page, teams[0]).filter({
      has: page
        .getByTestId('tournament-match-team')
        .filter({ has: page.getByText(teams[1], { exact: true }) }),
    }),
    '/api/gaming/game-server',
  )
  await page.mouse.move(0, 0)
  return dialog
}

// The popover of a seat on the public page. As the admin it loads the users for the desk's picker on every opening.
const openSeatPopover = async (page: Page, label: string) => {
  const users = page.waitForResponse(
    (response) => new URL(response.url()).pathname === '/api/admin/users',
  )
  await page.getByTestId(`seat-${label}`).click()
  const popover = page
    .locator('.v-overlay__content')
    .filter({ has: page.getByTestId('seat-popover-card') })
  await expect(popover).toBeVisible()
  await waitForOpenAnimation(popover)
  await users
  return popover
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
    // loads the users to pick the recipients from
    open: (page) =>
      openDialogLoading(
        page,
        page.getByTestId('home-announcements').getByTestId('dialog-open-add'),
        '/api/admin/users',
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
    open: (page) => openGamesDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'game-information-edit',
    path: '/gaming/gameInformation',
    open: async (page) => {
      const dialog = await openGamesDialog(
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
    skipOnMobile: 'a phone shows the agenda, whose entries open no details',
  },
  {
    name: 'timetable-event-edit',
    path: '/gaming/timetable',
    open: async (page, isMobile) => {
      // a phone shows the agenda instead of the calendar, with the edit button on the entry itself
      if (isMobile) {
        const entry = page
          .getByTestId('timetable-agenda-entry')
          .filter({ hasText: timetableEvent })
          .first()
        return openDialog(page, entry.getByTestId('button-edit'))
      }
      const details = await openTimetableEvent(page)
      return openDialog(page, details.getByTestId('button-edit'))
    },
  },
  {
    // loads the games to pick from
    name: 'game-search-add',
    path: '/gaming/gameSearch',
    open: (page) =>
      openDialogLoading(
        page,
        page.getByTestId('dialog-open-add'),
        '/api/gaming/game-search/games',
      ),
  },
  {
    // the admin can remove every search
    name: 'game-search-remove',
    path: '/gaming/gameSearch',
    open: (page) =>
      openDialog(
        page,
        page
          .getByTestId('game-search-card')
          .filter({ hasText: removedGameSearch })
          .getByTestId('game-search-remove'),
      ),
  },
  {
    name: 'tournament-add',
    path: '/gaming/tournaments',
    open: (page) => openGamesDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    // its registration is open, so its mode and settings can still change
    name: 'tournament-edit',
    path: openTournament,
    open: async (page) => {
      await page.getByTestId('tournament-admin-menu').click()
      const dialog = await openGamesDialog(
        page,
        page.getByTestId('tournament-edit'),
      )
      await expect(
        dialog.getByLabel(de.pages.tournaments.dialog.name),
      ).toHaveValue(openTournamentName)
      return dialog
    },
  },
  {
    name: 'tournament-team-add',
    path: `${openTournament}?tab=teams`,
    open: (page) => openDialog(page, page.getByTestId('teams-add-team')),
  },
  {
    name: 'tournament-seeds',
    path: `${openTournament}?tab=teams`,
    open: (page) => openDialog(page, page.getByTestId('teams-edit-seeds')),
  },
  {
    // the admin enters the result of a match of other teams
    name: 'tournament-match-report',
    path: runningTournament,
    open: (page) => openMatchDialog(page, readyMatch),
  },
  {
    // the admin's team confirms or disputes the result the other team reported, or the admin sets it
    name: 'tournament-match-confirm',
    path: runningTournament,
    open: (page) => openMatchDialog(page, reportedMatch),
  },
  {
    name: 'download-add',
    path: '/general/downloads',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    // switched to a link, which shows the link, size and checksum fields instead of the file
    name: 'download-add-link',
    path: '/general/downloads',
    open: async (page) => {
      const dialog = await openDialog(page, page.getByTestId('dialog-open-add'))
      await dialog.getByTestId('source-link').click()
      await expect(
        dialog.getByLabel(de.pages.downloads.dialog.checksum),
      ).toBeVisible()
      return dialog
    },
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
    // the cart holds an item, paid from the admin's balance, which the dialog shows
    name: 'order-checkout',
    path: '/general/orders',
    open: async (page) => {
      await offerCard(page, orderItem).getByTestId('order-offer-add').click()
      const dialog = await openDialog(
        page,
        page.getByTestId('order-cart-checkout'),
      )
      await dialog
        .getByRole('radio', { name: balanceMethod, exact: true })
        .check()
      await expect(dialog.getByTestId('order-checkout-balance')).toBeVisible()
      // the radio would show as hovered
      await page.mouse.move(0, 0)
      return dialog
    },
  },
  {
    name: 'order-item-edit',
    path: '/admin/orders?tab=items',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        rowWithCell(page, orderItem).getByTestId('button-edit'),
      )
      await expect(
        dialog.getByLabel(de.pages.ordersAdmin.items.name, { exact: true }),
      ).toHaveValue(orderItem)
      return dialog
    },
  },
  {
    name: 'order-bundle-edit',
    path: '/admin/orders?tab=bundles',
    open: async (page) => {
      const dialog = await openDialog(
        page,
        rowWithCell(page, orderBundle).getByTestId('button-edit'),
      )
      await expect(
        dialog.getByLabel(de.pages.ordersAdmin.bundles.name, { exact: true }),
      ).toHaveValue(orderBundle)
      return dialog
    },
  },
  {
    name: 'order-payment-method-add',
    path: '/admin/orders?tab=paymentMethods',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    // the counter rejects an open order
    name: 'order-reject',
    path: '/admin/orders',
    open: (page) =>
      openDialog(
        page,
        queueOrder(page, rejectedOrderNote).getByRole('button', {
          name: de.pages.ordersAdmin.queue.to.rejected,
          exact: true,
        }),
      ),
  },
  {
    // the counter shows the account of the admin's card, which it tops up
    name: 'order-top-up',
    path: '/admin/orders?tab=counter',
    open: async (page) => {
      await scanCard(page, visual.adminCardUid)
      return openDialog(page, page.getByTestId('counter-top-up'))
    },
  },
  {
    // a card nobody holds, which the counter links to an attendee picked in the dialog, whose field has the focus
    name: 'order-link-card',
    path: '/admin/orders?tab=counter',
    open: async (page) => {
      await scanCard(page, unknownCardUid)
      const dialog = await openDialog(page, page.getByTestId('counter-link'))
      await expect(
        dialog.getByRole('combobox', {
          name: de.pages.ordersAdmin.counter.user,
        }),
      ).toBeFocused()
      return dialog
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
  {
    name: 'seating-plan-add',
    path: '/admin/seating',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'seating-plan-activate',
    path: '/admin/seating',
    open: (page) =>
      openDialog(
        page,
        rowWithCell(page, 'Turnhalle').getByRole('button', {
          name: de.pages.seatingAdmin.activate,
        }),
      ),
  },
  {
    name: 'seating-clear',
    path: '/admin/seating',
    open: (page) =>
      openDialog(
        page,
        page.getByRole('button', { name: de.pages.seatingAdmin.clearAll }),
      ),
  },
  {
    // a free seat, with the desk's picker
    name: 'seating-seat-desk',
    path: '/general/seating',
    open: (page) => openSeatPopover(page, '9'),
  },
  {
    // orga's seat, which the desk can free
    name: 'seating-seat-taken',
    path: '/general/seating',
    open: (page) => openSeatPopover(page, '8'),
  },
  {
    name: 'permission-group-add',
    path: '/admin/permissionGroups',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    name: 'permission-group-edit',
    path: '/admin/permissionGroups',
    open: (page) =>
      openDialog(page, rowWithCell(page, 'Helfer').getByTestId('button-edit')),
  },
  {
    name: 'board-add',
    path: '/general/board',
    open: async (page) => {
      await boardPost(page, ownBoardPost)
      return openDialog(page, page.getByTestId('dialog-open-add'))
    },
  },
  {
    name: 'board-edit',
    path: '/general/board',
    open: async (page) =>
      openDialog(
        page,
        (await boardPost(page, ownBoardPost)).getByTestId('button-edit'),
      ),
  },
  {
    // the attendees to lend it to load once it opens
    name: 'board-lend',
    path: '/general/board',
    open: async (page) =>
      openDialogLoading(
        page,
        (await boardPost(page, lendableBoardPost)).getByTestId('board-lend'),
        '/api/general/attendees',
      ),
  },
  {
    // the users to assign load once it opens, and the start is the next full hour of the fixed clock
    name: 'duty-add',
    path: '/general/duty',
    open: (page) =>
      openDialogLoading(
        page,
        page.getByTestId('dialog-open-add'),
        '/api/general/duty/users',
      ),
  },
  {
    name: 'duty-edit',
    path: '/general/duty',
    open: (page) =>
      openDialogLoading(
        page,
        page
          .getByTestId('duty-shift')
          .filter({ hasText: dutyShift })
          .getByTestId('button-edit'),
        '/api/general/duty/users',
      ),
  },
  {
    // the deadline starts as the next full hour after the fixed clock
    name: 'food-run-add',
    path: '/general/food-runs',
    open: (page) => openDialog(page, page.getByTestId('dialog-open-add')),
  },
  {
    // the open food run of seedExampleData.ts, which the admin manages as a super user
    name: 'food-run-edit',
    path: '/general/food-runs/9001',
    open: (page) => openDialog(page, page.getByTestId('food-run-edit')),
  },
  {
    // the open money of seedExampleData.ts's orders and its two loans of the board, once both requests answered
    name: 'archive-party',
    path: '/admin/settings',
    open: async (page) => {
      const dialog = await openDialogLoading(
        page,
        page
          .getByTestId('settings-archive-party')
          .getByRole('button', { name: de.pages.settings.archiveParty }),
        '/api/admin/parties/open-loans',
      )
      await expect(dialog.getByTestId('archive-open-loans')).toBeVisible()
      return dialog
    },
  },
]

test.beforeEach(async ({ page }) => {
  // the frontend server runs with the same time, see fixedClock.mts
  await page.clock.setFixedTime(visual.fixedTime)
})

for (const { name, path, open, skipOnMobile } of dialogs) {
  test(`the ${name} dialog looks as before`, async ({ page, isMobile }) => {
    test.skip(isMobile && skipOnMobile !== undefined, skipOnMobile)
    await page.goto(path)
    await waitForHydration(page)

    const dialog = await open(page, isMobile)

    await expect(dialog).toHaveScreenshot(`dialog-${name}.png`, dialogOnly)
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

    await expect(dialog).toHaveScreenshot('dialog-login.png', dialogOnly)
  })

  // reached from the login dialog, as the seed for the screenshots turns the sign-up on
  test('the register dialog looks as before', async ({ page }) => {
    await page.goto('/')
    await waitForHydration(page)
    await openDialog(
      page,
      page
        .getByTestId('layout-header')
        .getByRole('button', { name: de.login.login }),
    )

    await page.getByTestId('register-link').click()
    // the login dialog fades out meanwhile and names the sign-up on its button, so the sign-up is found by a field
    // the login lacks
    const dialog = page
      .getByRole('dialog')
      .locator('.v-overlay__content')
      .filter({ has: page.getByLabel(de.register.confirmPassword) })
    await expect(dialog).toBeVisible()
    await waitForOpenAnimation(dialog)
    await expect(page.getByText(de.login.title, { exact: true })).toBeHidden()

    await expect(dialog).toHaveScreenshot('dialog-register.png', dialogOnly)
  })
})
