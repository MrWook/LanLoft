import { describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import { LiveUpdateTopic } from '@repo/shared/src/api/liveUpdates/liveUpdates.schema'
import { publishLiveUpdate } from '~~/tests/utils/liveUpdates'
import useSettings from '~/composables/useSettings'
import useTimetableLiveUpdates from './useTimetableLiveUpdates'

const follow = () => {
  const refresh = vi.fn().mockResolvedValue(undefined)
  const scope = effectScope()
  scope.run(() => {
    useTimetableLiveUpdates(refresh)
  })
  return { refresh, scope }
}

describe('useTimetableLiveUpdates', () => {
  it.each([LiveUpdateTopic.TIMETABLE, LiveUpdateTopic.TOURNAMENTS])(
    'should refresh on a live update of %s',
    async (topic) => {
      vi.useFakeTimers()
      const { refresh, scope } = follow()

      publishLiveUpdate(topic)
      await vi.advanceTimersByTimeAsync(1000)

      expect(refresh).toHaveBeenCalledOnce()
      scope.stop()
      vi.useRealTimers()
    },
  )

  it('should refresh once the tournaments are switched on or off', async () => {
    const { refresh, scope } = follow()
    const { settings } = useSettings()

    settings.value.config.timetableShowTournaments = false
    await nextTick()

    expect(refresh).toHaveBeenCalledOnce()

    settings.value.config.timetableShowTournaments = true
    await nextTick()

    expect(refresh).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('should not refresh when another setting changes', async () => {
    const { refresh, scope } = follow()
    const { settings } = useSettings()

    settings.value.config.name = 'Another party'
    await nextTick()

    expect(refresh).not.toHaveBeenCalled()
    scope.stop()
  })
})
