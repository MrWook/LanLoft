import { describe, expect, it, vi } from 'vitest'
import useApiCall from '~/composables/utils/useApiCall'
import init from './init'

vi.mock('~/composables/utils/useApiCall')

// Specs run as the client (import.meta.server is unset), the loading on the
// server is covered by the specs of useSettings, useUser and useTypes
describe('init plugin', () => {
  it('should not load anything on the client, the server state is reused', async () => {
    await init(useNuxtApp())

    expect(useApiCall).not.toHaveBeenCalled()
  })
})
