import { expect, test } from '@playwright/test'
import { uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

// There is no way to delete feedback, so every run leaves its entry behind
test('feedback sent by an anonymous visitor is listed on the feedback page', async ({
  browser,
  page,
}) => {
  const feedback = uniqueName('feedback')
  // attendees send feedback without logging in, the admin reads it with the stored session of this project
  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/')
  await waitForHydration(visitor)

  await visitor
    .getByTestId('layout-header')
    .getByRole('button', { name: de.feedback.feedback })
    .click()
  const dialog = visitor.getByRole('dialog')
  await dialog.getByLabel(de.feedback.username).fill('e2e')
  await dialog.getByLabel(de.feedback.feedback).fill(feedback)
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(visitor.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  await expect(dialog).toBeHidden()
  await visitorContext.close()

  await page.goto('/admin/feedback')

  await expect(
    page.getByRole('columnheader', {
      name: de.pages.feedback.table.feedback,
      exact: true,
    }),
  ).toBeVisible()
  // newest first, so the entry is on the first page of the table
  const row = page
    .getByRole('row')
    .filter({ has: page.getByRole('cell', { name: feedback, exact: true }) })
  await expect(row).toBeVisible()
  await expect(
    row.getByRole('cell', { name: 'e2e', exact: true }),
  ).toBeVisible()
})
