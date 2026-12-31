import { expect, test as setup } from '@playwright/test'
import { VISUAL_ADMIN_STORAGE_STATE, visual } from './env'

// Logs in once through the API of the visual backend and stores the JWT cookie for the `admin` project
setup('authenticate as admin', async ({ request }) => {
  const response = await request.post(
    `${visual.apiUrl}/api/authenticate/login`,
    {
      data: { username: visual.adminUsername, password: visual.adminPassword },
    },
  )
  expect(response.status()).toBe(200)

  await request.storageState({ path: VISUAL_ADMIN_STORAGE_STATE })
})
