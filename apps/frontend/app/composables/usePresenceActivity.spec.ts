// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { PRESENCE_IDLE_MS } from '@repo/shared/src/api/general/chat/chat.schema'
import {
  getSendPresenceSpy,
  publishLiveUpdatesReconnect,
} from '~~/tests/utils/liveUpdates'
import useUser from '~/composables/useUser'
import usePresenceActivity from './usePresenceActivity'

let scope: EffectScope
let visibility: DocumentVisibilityState = 'visible'

const setVisibility = (state: DocumentVisibilityState) => {
  visibility = state
  document.dispatchEvent(new Event('visibilitychange'))
}

const start = () => {
  scope = effectScope()
  scope.run(() => {
    usePresenceActivity()
  })
}

describe('usePresenceActivity', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    visibility = 'visible'
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(
      () => visibility,
    )
    useUser().user.value.isLoggedIn = true
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('sends idle after 5 minutes without input', () => {
    start()

    vi.advanceTimersByTime(PRESENCE_IDLE_MS - 1)
    expect(getSendPresenceSpy()).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)

    expect(getSendPresenceSpy()).toHaveBeenCalledExactlyOnceWith('idle')
  })

  it('keeps the tab active while input arrives', () => {
    start()

    vi.advanceTimersByTime(PRESENCE_IDLE_MS - 1000)
    document.dispatchEvent(new Event('keydown'))
    vi.advanceTimersByTime(PRESENCE_IDLE_MS - 1000)

    expect(getSendPresenceSpy()).not.toHaveBeenCalled()
  })

  it('sends idle when the tab is hidden', () => {
    start()

    setVisibility('hidden')

    expect(getSendPresenceSpy()).toHaveBeenCalledExactlyOnceWith('idle')
  })

  it('sends active when the tab is shown again', () => {
    start()
    setVisibility('hidden')

    setVisibility('visible')

    expect(getSendPresenceSpy()).toHaveBeenLastCalledWith('active')
  })

  it('sends active on the next input', () => {
    start()
    vi.advanceTimersByTime(PRESENCE_IDLE_MS)

    document.dispatchEvent(new Event('pointerdown'))

    expect(getSendPresenceSpy()).toHaveBeenCalledTimes(2)
    expect(getSendPresenceSpy()).toHaveBeenLastCalledWith('active')
  })

  it('sends nothing for repeated input', () => {
    start()

    for (let count = 0; count < 5; count++) {
      document.dispatchEvent(new Event('keydown'))
      document.dispatchEvent(new Event('wheel'))
      vi.advanceTimersByTime(2000)
    }

    expect(getSendPresenceSpy()).not.toHaveBeenCalled()
  })

  it('sends idle only once while the tab stays idle', () => {
    start()
    vi.advanceTimersByTime(PRESENCE_IDLE_MS)

    setVisibility('hidden')
    vi.advanceTimersByTime(PRESENCE_IDLE_MS * 2)

    expect(getSendPresenceSpy()).toHaveBeenCalledExactlyOnceWith('idle')
  })

  it('tells an idle tab again once the socket is back', () => {
    start()
    setVisibility('hidden')
    getSendPresenceSpy().mockClear()

    publishLiveUpdatesReconnect()

    expect(getSendPresenceSpy()).toHaveBeenCalledExactlyOnceWith('idle')
  })

  it('tells an active tab nothing once the socket is back', () => {
    start()

    publishLiveUpdatesReconnect()

    expect(getSendPresenceSpy()).not.toHaveBeenCalled()
  })

  it('reports nothing while nobody is logged in', async () => {
    useUser().user.value.isLoggedIn = false
    start()

    vi.advanceTimersByTime(PRESENCE_IDLE_MS)
    setVisibility('hidden')
    await nextTick()

    expect(getSendPresenceSpy()).not.toHaveBeenCalled()
  })
})
