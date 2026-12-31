import { expect, test } from '@playwright/test'
import { waitForHydration } from '../../support/nuxt'
import { editablePages } from '../../support/pages'

// The admin counterpart is in tests/admin/admin.spec.ts, the one for logged in users without admin rights in
// tests/admin/users.spec.ts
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
