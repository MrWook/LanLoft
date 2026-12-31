// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import pushNavigation, { PUSH_NAVIGATE_MESSAGE } from './pushNavigation.client'

// Installs a fake service worker container and returns what the plugin registered for its messages.
const setup = () => {
  const serviceWorker = new EventTarget()
  vi.stubGlobal('navigator', { serviceWorker })
  void pushNavigation(useNuxtApp())
  return (data: unknown) => {
    serviceWorker.dispatchEvent(new MessageEvent('message', { data }))
  }
}

describe('pushNavigation plugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should route to the page of the notification', () => {
    const post = setup()

    post({
      type: PUSH_NAVIGATE_MESSAGE,
      url: `${window.location.origin}/general/food-runs/4`,
    })

    expect(navigateTo).toHaveBeenCalledExactlyOnceWith('/general/food-runs/4')
  })

  it('should stay on the page for a notification without a page of its own', () => {
    const post = setup()

    post({ type: PUSH_NAVIGATE_MESSAGE, url: `${window.location.origin}/` })

    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('should ignore another origin and other messages', () => {
    const post = setup()

    post({ type: PUSH_NAVIGATE_MESSAGE, url: 'https://example.com/admin' })
    post({ type: 'other', url: `${window.location.origin}/general/help-desk` })
    post(null)

    expect(navigateTo).not.toHaveBeenCalled()
  })

  it('should do nothing without a service worker', () => {
    vi.stubGlobal('navigator', {})

    expect(() => void pushNavigation(useNuxtApp())).not.toThrow()
  })
})
