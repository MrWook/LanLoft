import { type APIRequestContext, expect, test } from '@playwright/test'
import {
  apiUrl,
  newAdminRequest,
  removeLeftovers,
  runAll,
  uniqueName,
} from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration, waitForLiveUpdates } from '../../support/nuxt'

interface TimetableEntry {
  id: number
  title: string
}

const labels = de.pages.timetable
const hour = 60 * 60 * 1000

// The tests run in parallel in one environment, so each one only removes the events that carry its own name
let base: string
let adminRequest: APIRequestContext

test.beforeEach(async () => {
  base = uniqueName('timetable')
  adminRequest = await newAdminRequest()
})

test.afterEach(async () => {
  await runAll(
    () =>
      removeLeftovers<TimetableEntry>(
        adminRequest,
        '/gaming/timetable',
        (event) => event.title.startsWith(base),
        (event) => `/gaming/timetable/${event.id}`,
      ),
    () => adminRequest.dispose(),
  )
})

// An event from `startIn` to `endIn` milliseconds from now, a negative one lies in the past
const addEvent = async (title: string, startIn: number, endIn: number) => {
  const now = Date.now()
  const response = await adminRequest.post(apiUrl('/gaming/timetable'), {
    data: {
      title,
      details: `${title}-details`,
      start: new Date(now + startIn).toISOString(),
      end: new Date(now + endIn).toISOString(),
    },
  })
  expect(response.status()).toBe(200)
}

// A past, a running and an upcoming event. The running one started days ago, so it comes before whatever else of the
// environment runs at the moment.
const addPastRunningUpcoming = async () => {
  const [past, running, upcoming] = ['past', 'running', 'upcoming'].map(
    (suffix) => `${base}-${suffix}`,
  )
  await addEvent(past, -3 * hour, -2 * hour)
  await addEvent(running, -72 * hour, hour)
  await addEvent(upcoming, 2 * hour, 3 * hour)
  return { past, running, upcoming }
}

test.describe('on a phone', () => {
  // the calendar is for wide screens, a phone shows the agenda
  test.use({ viewport: { width: 390, height: 844 } })

  test('the agenda lists the events in order, names the running and the past ones and explains the colors', async ({
    page,
  }) => {
    const { past, running, upcoming } = await addPastRunningUpcoming()

    await page.goto('/gaming/timetable')
    await waitForHydration(page)
    await expect(page.getByTestId('timetable-calendar')).toBeHidden()

    await expect(
      page.getByTestId('timetable-legend').getByRole('listitem'),
    ).toHaveText([
      labels.legend.upcoming,
      labels.legend.running,
      labels.legend.past,
    ])

    const agenda = page.getByTestId('timetable-list')
    await expect(agenda).toBeVisible()
    const entries = agenda
      .getByTestId('timetable-agenda-entry')
      .filter({ hasText: base })
    // by their start: the running one started first
    await expect(entries).toHaveCount(3)
    await expect(entries.nth(0)).toContainText(running)
    await expect(entries.nth(1)).toContainText(past)
    await expect(entries.nth(2)).toContainText(upcoming)

    const entry = (title: string) => entries.filter({ hasText: title })
    await expect(
      entry(running).getByTestId('timetable-agenda-status'),
    ).toHaveText(labels.legend.running)
    await expect(entry(past).getByTestId('timetable-agenda-status')).toHaveText(
      labels.legend.past,
    )
    // upcoming is the usual case, which goes without a name
    await expect(
      entry(upcoming).getByTestId('timetable-agenda-status'),
    ).toHaveCount(0)
    await expect(entry(upcoming)).toContainText(`${upcoming}-details`)
    // a visitor may not change the timetable
    await expect(agenda.getByTestId('button-edit')).toHaveCount(0)
    await expect(page.getByTestId('dialog-open-add')).toHaveCount(0)
  })
})

test('the home page shows what runs now and comes next, without the past, and takes a new event live', async ({
  page,
}) => {
  await page.goto('/')
  await waitForHydration(page)
  await waitForLiveUpdates(page)
  const nowNext = page.getByTestId('home-nowNext')
  await expect(nowNext).toContainText(labels.nowNext)

  const { past, running, upcoming } = await addPastRunningUpcoming()

  const entries = nowNext
    .getByTestId('timetable-agenda-entry')
    .filter({ hasText: base })
  await expect(entries).toHaveCount(2)
  await expect(entries.nth(0)).toContainText(running)
  await expect(
    entries.nth(0).getByTestId('timetable-agenda-status'),
  ).toHaveText(labels.legend.running)
  await expect(entries.nth(1)).toContainText(upcoming)
  await expect(nowNext).not.toContainText(past)

  await nowNext.getByRole('link', { name: de.showMore }).click()
  await expect(page).toHaveURL('/gaming/timetable')
})
