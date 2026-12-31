// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { effectScope, nextTick } from 'vue'
import type { SimulationStatusPayload } from '@repo/shared/src/api/admin/simulation/simulation.schema'
import useApiCall from '~/composables/utils/useApiCall'
import usePartySimulation from './usePartySimulation'

vi.mock('~/composables/utils/useApiCall')

const stopped: SimulationStatusPayload = {
  available: true,
  running: false,
  startedAt: null,
  counts: {},
  refused: 0,
  errors: 0,
}
const running: SimulationStatusPayload = {
  ...stopped,
  running: true,
  startedAt: '2026-10-16T18:00:00.000Z',
  counts: { checkIn: 3 },
}

describe('usePartySimulation', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.mocked(useApiCall).mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('should load the status at once and every 5 seconds', async () => {
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!

    await vi.advanceTimersByTimeAsync(0)
    expect(useApiCall).toHaveBeenCalledWith('/admin/simulation/', {})
    expect($simulation.status.value).toEqual(stopped)

    await vi.advanceTimersByTimeAsync(5000)
    expect(useApiCall).toHaveBeenCalledTimes(2)
    scope.stop()
  })

  it('should take the status from the answer of start and stop', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!
    await vi.advanceTimersByTimeAsync(0)

    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    await $simulation.start()
    expect(useApiCall).toHaveBeenLastCalledWith(
      '/admin/simulation/start',
      { method: 'post' },
      'pages.settings.simulation.start',
    )
    await nextTick()
    expect($simulation.status.value).toEqual(running)

    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    await $simulation.stop()
    expect(useApiCall).toHaveBeenLastCalledWith(
      '/admin/simulation/stop',
      { method: 'post' },
      'pages.settings.simulation.stop',
    )
    await nextTick()
    expect($simulation.status.value).toEqual(stopped)
    scope.stop()
  })

  it('should keep the status when a request fails', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(running)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!
    await vi.advanceTimersByTimeAsync(0)

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await $simulation.stop()
    await nextTick()

    expect($simulation.status.value).toEqual(running)
    scope.stop()
  })

  it('should stop polling with its scope', async () => {
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    const scope = effectScope()
    scope.run(() => usePartySimulation())
    await vi.advanceTimersByTimeAsync(0)
    scope.stop()
    vi.mocked(useApiCall).mockClear()

    await vi.advanceTimersByTimeAsync(20000)

    expect(useApiCall).not.toHaveBeenCalled()
  })
})
