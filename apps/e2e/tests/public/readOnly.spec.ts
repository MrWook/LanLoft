import { expect, test } from '@playwright/test'
import { waitForHydration } from '../../support/nuxt'

// Pages whose add/edit/delete controls are gated by route permissions; the admin counterpart is in
// tests/admin/admin.spec.ts
const editablePages = [
  '/general/rules',
  '/general/downloads',
  '/gaming/gameInformation',
  '/gaming/server',
  '/gaming/timetable',
]

for (const path of editablePages) {
  test(`anonymous visitors cannot change the content of ${path}`, async ({
    page,
  }) => {
    await page.goto(path)
    await waitForHydration(page)

    await expect(page.getByTestId('dialog-open-add')).toHaveCount(0)
    await expect(page.getByTestId('button-delete')).toHaveCount(0)
    await expect(page.getByTestId('button-edit')).toHaveCount(0)
  })
}
