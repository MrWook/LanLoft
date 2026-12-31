import { Agent, fetch } from 'undici'
import type { WebhookFetch } from '../../helper/WebhookSender'
import {
  createPublicLookup,
  NotPublicAddressError,
} from './assertPublicAddress'

// The fetch of the webhook sender: its sockets connect only to an address the lookup has checked, so a host that
// answers a private address when the request connects is refused like one that answers it before. undici's own fetch
// goes with its Agent, the fetch of Node bundles another undici version.
export const createPublicFetch = (
  lookup: ReturnType<typeof createPublicLookup> = createPublicLookup(),
): WebhookFetch => {
  const dispatcher = new Agent({ connect: { lookup } })
  return async (url, init) => {
    try {
      const response = await fetch(url, { ...init, dispatcher })
      return response
    } catch (error) {
      // undici reports the refused address as the cause of a "fetch failed"; the sender tells it from a failure by
      // its class
      if (
        error instanceof Error &&
        error.cause instanceof NotPublicAddressError
      ) {
        throw error.cause
      }
      throw error
    }
  }
}

export default createPublicFetch
