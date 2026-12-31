import {
  type APIRequestContext,
  expect,
  request as playwrightRequest,
} from '@playwright/test'
import { ADMIN_STORAGE_STATE, env } from './env'

// The suite runs against a shared environment, so everything a test creates gets a name no other test or run uses
export const uniqueName = (prefix: string) => {
  const suffix = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
  return `e2e-${prefix}-${suffix}`
}

export const apiUrl = (path: string) => `${env.apiUrl}/api${path}`

// The `request` fixture uses the session of the test's page; this one always has the stored admin session,
// e.g. to prepare data for a test that browses logged out. Dispose it at the end of the test.
export const newAdminRequest = () =>
  playwrightRequest.newContext({ storageState: ADMIN_STORAGE_STATE })

// Deletes what a test created through the UI when the test failed before its own delete step.
// Needs the admin session, so only call it from tests/admin. `entriesOf` picks the entries of a list route that
// answers with more than them, e.g. the permission groups next to the grantable permissions.
export const removeLeftovers = async <Entry>(
  request: APIRequestContext,
  listPath: string,
  isLeftover: (entry: Entry) => boolean,
  deletePath: (entry: Entry) => string,
  entriesOf: (body: unknown) => Entry[] = (body) => body as Entry[],
) => {
  const response = await request.get(apiUrl(listPath))
  expect(response.status()).toBe(200)
  const entries = entriesOf(await response.json())

  for (const entry of entries.filter(isLeftover)) {
    await request.delete(apiUrl(deletePath(entry)))
  }
}

// Runs every step, also when one of the steps before failed, and fails with all the failures
export const runAll = async (...steps: (() => Promise<unknown>)[]) => {
  const errors: unknown[] = []
  for (const step of steps) {
    try {
      await step()
    } catch (error) {
      errors.push(error)
    }
  }
  if (errors.length > 0) {
    throw new AggregateError(errors, 'The cleanup of the test failed')
  }
}
