import { type APIRequestContext, expect, test } from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import { loginAsAttendee } from '../../support/attendee'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { selectOption, typeOption, widgetByTitle } from '../../support/vuetify'

interface TimetableEntry {
  id: number
  title: string
}

const { dialog: labels } = de.pages.timetable
const hour = 60 * 60 * 1000
let title: string

test.beforeEach(() => {
  title = uniqueName('event')
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<TimetableEntry>(
    request,
    '/gaming/timetable',
    (event) => event.title.startsWith(title),
    (event) => `/gaming/timetable/${event.id}`,
  )
  // the attendee of the reminder test, whose reminders go with them
  await removeLeftovers<{ id: number; username: string }>(
    request,
    '/admin/users',
    (user) => user.username.startsWith(title),
    (user) => `/admin/users/${user.id}`,
  )
})

test('admin adds, renames and deletes a timetable event', async ({ page }) => {
  const renamedTitle = `${title}-renamed`
  // the desktop viewport shows the calendar, the list for narrow screens is hidden
  const calendar = page.getByTestId('timetable-calendar')
  await page.goto('/gaming/timetable')
  await waitForHydration(page)

  // the days to choose from are the days of the LAN party from the settings
  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(labels.title).fill(title)
  await dialog.getByLabel(labels.details).fill('added by e2e')
  await selectOption(dialog, labels.startDay)
  await typeOption(
    dialog.getByRole('combobox', { name: labels.startTime }),
    '10:00',
  )
  await selectOption(dialog, labels.endDay)
  await typeOption(
    dialog.getByRole('combobox', { name: labels.endTime }),
    '12:00',
  )
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await calendar.getByText(title, { exact: true }).click()
  await widgetByTitle(page, title).getByTestId('button-edit').click()
  await expect(dialog.getByLabel(labels.title)).toHaveValue(title)
  // the event is shown through the form fields only, not dumped as raw data
  await expect(dialog).not.toContainText('"details":')
  await dialog.getByLabel(labels.title).fill(renamedTitle)
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  await calendar.getByText(renamedTitle, { exact: true }).click()
  await widgetByTitle(page, renamedTitle).getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(calendar.getByText(renamedTitle, { exact: true })).toBeHidden()
})

test.describe('reminders', () => {
  const addEvent = async (
    request: APIRequestContext,
    name: string,
    startIn: number,
    endIn: number,
  ) => {
    const now = Date.now()
    const response = await request.post(apiUrl('/gaming/timetable'), {
      data: {
        title: name,
        details: `${name}-details`,
        start: new Date(now + startIn).toISOString(),
        end: new Date(now + endIn).toISOString(),
      },
    })
    expect(response.status()).toBe(200)
    return ((await response.json()) as TimetableEntry).id
  }

  const isReminderList = (
    payload: unknown,
  ): payload is { timetableIds: number[] } =>
    typeof payload === 'object' &&
    payload !== null &&
    'timetableIds' in payload &&
    Array.isArray(payload.timetableIds) &&
    payload.timetableIds.every((id) => typeof id === 'number')

  const reminders = async (request: APIRequestContext) => {
    const response = await request.get(apiUrl('/gaming/timetable/reminders'))
    expect(response.status()).toBe(200)
    const payload: unknown = await response.json()
    if (!isReminderList(payload)) {
      throw new Error('The reminders answer has no list of timetable ids')
    }
    return payload.timetableIds
  }

  // The calendar of a desktop shows only the days of the party from the settings, which a test may not change in the
  // shared environment, so the bells are tested in the agenda of a phone.
  test.describe('on a phone', () => {
    test.use({ viewport: { width: 390, height: 844 } })

    test('the bell of an upcoming event sets and clears the reminder, which a reload keeps; a past event has none', async ({
      page,
      request,
    }) => {
      const id = await addEvent(request, `${title}-up`, 2 * hour, 3 * hour)
      await addEvent(request, `${title}-old`, -3 * hour, -2 * hour)
      await page.goto('/gaming/timetable')
      await waitForHydration(page)

      const entries = page.getByTestId('timetable-agenda-entry')
      const upcoming = entries.filter({ hasText: `${title}-up` })
      const past = entries.filter({ hasText: `${title}-old` })
      await expect(past).toHaveCount(1)
      await expect(past.getByTestId('timetable-remind')).toHaveCount(0)

      const bell = upcoming.getByTestId('timetable-remind')
      await bell.click()
      await expect(bell).toHaveAttribute('aria-pressed', 'true')
      expect(await reminders(request)).toContain(id)

      await page.reload()
      await waitForHydration(page)
      await expect(bell).toHaveAttribute('aria-pressed', 'true')

      await bell.click()
      await expect(bell).toHaveAttribute('aria-pressed', 'false')
      expect(await reminders(request)).not.toContain(id)
    })

    // the admin passes every permission check, so the attendee shows that the user group holds timetableRemind
    test('an attendee sets and clears the reminder of an upcoming event with the bell', async ({
      browser,
      request,
    }) => {
      await addEvent(request, `${title}-up`, 2 * hour, 3 * hour)
      const { context, attendee } = await loginAsAttendee(
        browser,
        request,
        '/gaming/timetable',
        `${title}-attendee`,
      )
      try {
        // the context of the attendee is not the one of the test, so it gets the phone here
        await attendee.setViewportSize({ width: 390, height: 844 })
        await attendee.reload()
        await waitForHydration(attendee)
        const bell = attendee
          .getByTestId('timetable-agenda-entry')
          .filter({ hasText: `${title}-up` })
          .getByTestId('timetable-remind')
        await bell.click()
        await expect(bell).toHaveAttribute('aria-pressed', 'true')

        await attendee.reload()
        await waitForHydration(attendee)
        await expect(bell).toHaveAttribute('aria-pressed', 'true')

        await bell.click()
        await expect(bell).toHaveAttribute('aria-pressed', 'false')
      } finally {
        await context.close()
      }
    })
  })
})
