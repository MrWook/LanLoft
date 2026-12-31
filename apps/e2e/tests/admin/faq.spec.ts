import { expect, test } from '@playwright/test'
import { apiUrl, uniqueName } from '../../support/api'
import de from '../../support/i18n'
import { waitForHydration } from '../../support/nuxt'

interface MarkupEntry {
  id: number
  content: string
  version: number
}

// The FAQ is a single entry every visitor sees, so this is the only test that changes it and it restores the
// original content afterwards
const faq = { name: 'faq', language: 'de' }
let original: MarkupEntry

test.beforeEach(async ({ request }) => {
  const response = await request.get(apiUrl('/markup'), { params: faq })
  expect(response.status()).toBe(200)
  original = (await response.json()) as MarkupEntry
})

// the save over the current version, as the edit refuses one over a text that changed since it was loaded
test.afterEach(async ({ request }) => {
  const current = await request.get(apiUrl('/markup'), { params: faq })
  const { version } = (await current.json()) as MarkupEntry
  const response = await request.put(apiUrl(`/markup/${original.id}`), {
    data: { ...faq, content: original.content, version },
  })
  expect(response.status()).toBe(200)
})

test('admin edits the FAQ and visitors see the new content', async ({
  browser,
  page,
}) => {
  const question = uniqueName('faq')
  await page.goto('/general/faq')
  await waitForHydration(page)

  const editor = page.getByTestId('template-markdown-update')
  await editor
    .getByRole('textbox')
    .fill(`${original.content}\n\n## ${question}`)
  await editor.getByRole('button', { name: de.form.save }).click()

  await expect(page.getByTestId('toast')).toContainText(
    de.server.API_PUT_SUCCEED,
  )

  const visitorContext = await browser.newContext({
    storageState: { cookies: [], origins: [] },
  })
  const visitor = await visitorContext.newPage()
  await visitor.goto('/general/faq')

  await expect(
    visitor.getByRole('heading', { name: question, exact: true }),
  ).toBeVisible()
  await expect(visitor.getByTestId('template-markdown-update')).toBeHidden()
  await visitorContext.close()
})
