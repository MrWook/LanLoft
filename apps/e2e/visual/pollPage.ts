import { expect, type Page } from '@playwright/test'
import de from '../support/i18n'
import { visual } from './env'

interface PollEntry {
  expires: string
  items: { votes: number | null }[]
  ownVotes: number[]
}

interface PollList {
  serverTime: string
  polls: PollEntry[]
}

// the polls of seedExampleData.ts: an open one the admin has not voted on and an open one the admin voted on
export const unvotedPoll = 'Welches Spiel spielen wir heute Nacht?'
export const votedPoll = 'Was gibt es morgen zum Frühstück?'

// Opens the poll page from the hydrated page the browser is on. The backend runs on the real clock, by which every
// seeded poll has ended, so it sends all results. The browser gets the list as a backend at the fixed clock would
// answer it: its server time, and no results of the open polls the admin has not voted on. The server renders a
// page with the real list, so the page is opened through the sidebar, which loads the list in the browser.
export const openPollPage = async (page: Page) => {
  const serverTime = new Date(visual.fixedTime)
  await page.route(`${visual.apiUrl}/api/general/poll`, async (route) => {
    // the real response, for the seeded polls and the CORS headers
    const response = await route.fetch()
    const list = (await response.json()) as PollList
    await route.fulfill({
      response,
      json: {
        serverTime: serverTime.toISOString(),
        polls: list.polls.map((poll) => {
          const showResults =
            new Date(poll.expires) <= serverTime || poll.ownVotes.length > 0
          return showResults
            ? poll
            : {
                ...poll,
                items: poll.items.map((item) => ({ ...item, votes: null })),
              }
        }),
      },
    })
  })
  await page
    .getByTestId('layout-sidebar')
    .getByText(de.menu.general.poll, { exact: true })
    .click()
  await expect(page).toHaveURL('/general/poll')
  await expect(page.getByTestId('poll-section-open')).toBeVisible()
  await expect(page.getByTestId('poll-section-closed')).toBeVisible()
}
