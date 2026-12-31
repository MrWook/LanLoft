import { expect, test } from '@playwright/test'
import { removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'
import { typeOption } from '../../support/vuetify'

interface RuleEntry {
  id: number
  text: string
}

let text: string

test.beforeEach(() => {
  text = uniqueName('rule')
})

test.afterEach(async ({ request }) => {
  await removeLeftovers<RuleEntry>(
    request,
    '/general/rules?language=de',
    (rule) => rule.text === text,
    (rule) => `/general/rules/${rule.id}`,
  )
})

test('admin adds a rule and deletes it again', async ({ page }) => {
  const content = page.getByTestId('layout-content')
  await page.goto('/general/rules')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.rules.dialog.text).fill(text)
  await typeOption(
    dialog.getByRole('combobox', { name: de.pages.rules.dialog.language }),
    'de',
  )
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const rule = content.getByTestId('layout-widget').filter({ hasText: text })
  await expect(rule).toBeVisible()

  await rule.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(rule).toBeHidden()
})
