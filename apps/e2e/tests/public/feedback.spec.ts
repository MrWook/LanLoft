import { expect, test } from '@playwright/test'
import { ruleRequire } from '@lan-loft/frontend/apps/frontend/utils/formRules'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

test('the feedback dialog is not sent without a message', async ({ page }) => {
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
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(
    dialog.getByLabel(de.feedback.feedback),
  ).toHaveAccessibleDescription(String(ruleRequire('')))
  await expect(dialog).toBeVisible()
  expect(isFeedbackSent).toBe(false)
})
