import { describe, expect, it } from 'vitest'
import {
  createPublicLookup,
  NotPublicAddressError,
} from './assertPublicAddress'
import createPublicFetch from './publicFetch'

const init = () => ({
  method: 'POST' as const,
  headers: { 'content-type': 'application/json' },
  body: '{}',
  redirect: 'manual' as const,
  signal: AbortSignal.timeout(5000),
})

describe('createPublicFetch', () => {
  it('refuses a name that resolves to a private address when the socket connects', async () => {
    // the name answers the loopback only now, after the check before the request had passed it
    const publicFetch = createPublicFetch(
      createPublicLookup(async () => [{ address: '127.0.0.1', family: 4 }]),
    )

    await expect(
      publicFetch('https://hooks.example.com/hook', init()),
    ).rejects.toThrow(NotPublicAddressError)
  })
})
