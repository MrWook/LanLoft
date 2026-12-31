import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick, type EffectScope } from 'vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import {
  publishLiveUpdate,
  setLiveUpdatesConnected,
} from '~~/tests/utils/liveUpdates'
import pollInterval from '~/utils/pollInterval'
import useLiveUpdates from './useLiveUpdates'

let scope: EffectScope

const setup = (
  topics: LiveUpdateTopic | LiveUpdateTopic[] = LiveUpdateTopic.PLAYING,
) => {
  const refresh = vi.fn<() => Promise<void>>().mockResolvedValue(undefined)
  scope.run(() => {
    useLiveUpdates(topics, refresh)
  })
  return refresh
}

describe('useLiveUpdates', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    scope = effectScope()
  })

  afterEach(() => {
    scope.stop()
    vi.useRealTimers()
  })

  it('should refresh on a live update of its topic', () => {
    setLiveUpdatesConnected(true)
    const refresh = setup()

    publishLiveUpdate(LiveUpdateTopic.PLAYING)

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should not refresh on a live update of another topic', () => {
    setLiveUpdatesConnected(true)
    const refresh = setup()

    publishLiveUpdate(LiveUpdateTopic.RULES)

    expect(refresh).not.toHaveBeenCalled()
  })

  it('should refresh on a live update of any of its topics', () => {
    setLiveUpdatesConnected(true)
    const refresh = setup([LiveUpdateTopic.PLAYING, LiveUpdateTopic.SEATING])

    publishLiveUpdate(LiveUpdateTopic.SEATING)

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should refresh once on a live update of several of its topics', () => {
    setLiveUpdatesConnected(true)
    const refresh = setup([LiveUpdateTopic.PLAYING, LiveUpdateTopic.SEATING])

    publishLiveUpdate(LiveUpdateTopic.PLAYING, LiveUpdateTopic.SEATING)

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should poll once per poll interval for several topics while disconnected', async () => {
    const refresh = setup([LiveUpdateTopic.PLAYING, LiveUpdateTopic.SEATING])

    await vi.advanceTimersByTimeAsync(pollInterval)

    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should not poll while connected', async () => {
    setLiveUpdatesConnected(true)
    const refresh = setup()

    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect(refresh).not.toHaveBeenCalled()
  })

  it('should poll every poll interval while disconnected', async () => {
    const refresh = setup()

    await vi.advanceTimersByTimeAsync(pollInterval - 1)
    expect(refresh).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(refresh).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(pollInterval)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('should poll once the connection drops and stop again once it is back', async () => {
    setLiveUpdatesConnected(true)
    const refresh = setup()

    setLiveUpdatesConnected(false)
    await nextTick()
    await vi.advanceTimersByTimeAsync(pollInterval)
    expect(refresh).toHaveBeenCalledOnce()

    setLiveUpdatesConnected(true)
    await nextTick()
    await vi.advanceTimersByTimeAsync(pollInterval * 3)
    expect(refresh).toHaveBeenCalledOnce()
  })

  it('should neither refresh nor poll once its scope is disposed', async () => {
    const refresh = setup()

    scope.stop()
    publishLiveUpdate(LiveUpdateTopic.PLAYING)
    await vi.advanceTimersByTimeAsync(pollInterval * 3)

    expect(refresh).not.toHaveBeenCalled()
  })
})
