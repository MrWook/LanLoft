import { expect, test } from '@playwright/test'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

test('the feedback dialog cannot be sent without a message or a rating', async ({
  page,
}) => {
  await page.goto('/')
  await waitForHydration(page)
  let isFeedbackSent = false
  page.on('request', (request) => {
    if (request.url().endsWith('/api/admin/feedback')) {
      isFeedbackSent = true
    }
  })

  await page
    .getByTestId('layout-header')
    .getByRole('button', { name: de.feedback.feedback })
    .click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.feedback.username).fill('e2e')
  // send stays disabled until there is a message or a rating
  await expect(
    dialog.getByRole('button', { name: de.form.submit }),
  ).toBeDisabled()
  await dialog.getByLabel(de.feedback.feedback).fill('   ')
  await expect(
    dialog.getByRole('button', { name: de.form.submit }),
  ).toBeDisabled()
  await expect(dialog).toBeVisible()
  expect(isFeedbackSent).toBe(false)
})
