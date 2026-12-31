import { expect, test as setup } from '@playwright/test'
import { apiUrl } from '../support/api'
import { ADMIN_STORAGE_STATE, env } from '../support/env'

// Logs in once through the API and stores the JWT cookie for the `admin` project.
// The UI login flow itself is covered by tests/public/authentication.spec.ts.
setup('authenticate as admin', async ({ request }) => {
  expect(
    env.adminPassword,
    'E2E_ADMIN_PASSWORD is not set, see apps/e2e/.env.example',
  ).not.toBe('')

  const response = await request.post(`${env.apiUrl}/api/authenticate/login`, {
    data: { username: env.adminUsername, password: env.adminPassword },
  })
  expect(response.status()).toBe(200)
  // a flagged admin gets passwordChangeRequired from every admin route, so the suite would fail all over
  const { mustChangePassword } = (await response.json()) as {
    mustChangePassword: boolean
  }
  expect(
    mustChangePassword,
    'the admin still has to change the seeded password, change it on /profile and update E2E_ADMIN_PASSWORD',
  ).toBe(false)

  // The suite reads German labels (support/i18n.ts), and a fresh environment starts in English
  const languageResponse = await request.put(apiUrl('/admin/settings'), {
    data: { settings: { language: 'de' } },
  })
  expect(languageResponse.status()).toBe(200)

  await request.storageState({ path: ADMIN_STORAGE_STATE })
})
