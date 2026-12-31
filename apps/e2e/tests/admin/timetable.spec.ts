import { expect, test } from '@playwright/test'
import { removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { selectOption, typeOption, widgetByTitle } from '../../support/vuetify'

interface TimetableEntry {
  id: number
  title: string
}

const { dialog: labels } = de.pages.timetable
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
