import { expect, test } from '@playwright/test'
import { apiUrl, removeLeftovers, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface RuleEntry {
  id: number
  text: string
}

let text: string

// Moving a rule sends every rule of the language, so these tests run one after the other: otherwise a rule another test
// added meanwhile would be missing from the move, and the backend refuses that order
test.describe.configure({ mode: 'default' })

test.beforeEach(() => {
  text = uniqueName('rule')
})

test.afterEach(async ({ request }) => {
  // rules are listed per language
  for (const language of ['de', 'en']) {
    await removeLeftovers<RuleEntry>(
      request,
      `/general/rules?language=${language}`,
      (rule) => rule.text.startsWith(text),
      (rule) => `/general/rules/${rule.id}`,
    )
  }
})

test('admin adds, edits and deletes a rule', async ({ page }) => {
  const editedText = `${text}-edited`
  const content = page.getByTestId('layout-content')
  await page.goto('/general/rules')
  await waitForHydration(page)

  await page.getByTestId('dialog-open-add').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel(de.pages.rules.dialog.text).fill(text)
  await dialog.getByRole('button', { name: de.form.submit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_POST_SUCCEED,
  )
  const rule = content
    .getByTestId('layout-widget-list-entry')
    .filter({ hasText: text })
  await expect(rule).toBeVisible()

  await rule.getByTestId('button-edit').click()
  await expect(dialog.getByLabel(de.pages.rules.dialog.text)).toHaveValue(text)
  await dialog.getByLabel(de.pages.rules.dialog.text).fill(editedText)
  await dialog.getByRole('button', { name: de.form.edit }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )
  const editedRule = content
    .getByTestId('layout-widget-list-entry')
    .filter({ hasText: editedText })
  await expect(editedRule).toBeVisible()

  await editedRule.getByTestId('button-delete').click()
  await page
    .getByRole('dialog')
    .getByRole('button', { name: de.form.delete })
    .click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_DELETE_SUCCEED,
  )
  await expect(editedRule).toBeHidden()
})

test('admin moves a rule up', async ({ page, request }) => {
  // the settings language of the seeded environment is de, a new rule goes to the end
  for (const suffix of ['a', 'b']) {
    const response = await request.post(apiUrl('/general/rules'), {
      data: { text: `${text}-${suffix}`, language: 'de' },
    })
    expect(response.status()).toBe(200)
  }
  await page.goto('/general/rules')
  await waitForHydration(page)
  const entries = page
    .getByTestId('layout-content')
    .getByTestId('layout-widget-list-entry')
    .filter({ hasText: text })

  await entries
    .filter({ hasText: `${text}-b` })
    .getByTestId('rule-move-up')
    .click()

  await expect(entries.first()).toContainText(`${text}-b`)
  await expect(entries.last()).toContainText(`${text}-a`)
})

test('only rules in the language from the settings are listed', async ({
  page,
  request,
}) => {
  // the settings language of the seeded environment is de
  for (const language of ['de', 'en']) {
    const response = await request.post(apiUrl('/general/rules'), {
      data: { text: `${text}-${language}`, language },
    })
    expect(response.status()).toBe(200)
  }

  await page.goto('/general/rules')

  const content = page.getByTestId('layout-content')
  await expect(content.getByText(`${text}-de`, { exact: true })).toBeVisible()
  await expect(content.getByText(`${text}-en`, { exact: true })).toBeHidden()
})
