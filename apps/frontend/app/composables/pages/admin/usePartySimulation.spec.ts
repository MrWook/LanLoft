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
    expect(useApiCall).toHaveBeenCalledWith(
      '/admin/simulation/',
      {},
      undefined,
      expect.any(Function),
    )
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

  it('should toast only the first failure of a streak of failed polls', async () => {
    vi.mocked(useApiCall).mockResolvedValue(null)
    const scope = effectScope()
    scope.run(() => usePartySimulation())
    await vi.advanceTimersByTimeAsync(10000)
    const [, , , onError] = vi.mocked(useApiCall).mock.calls[0]

    // the first failure keeps its toast, the ones after it stay quiet
    expect(onError?.('x')).toBe(false)
    expect(onError?.('x')).toBe(true)
    expect(onError?.('x')).toBe(true)
    scope.stop()
  })

  it('should toast again after a successful poll ended the streak', async () => {
    vi.mocked(useApiCall).mockResolvedValue(stopped)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!
    await vi.advanceTimersByTimeAsync(0)
    const [, , , onError] = vi.mocked(useApiCall).mock.calls[0]
    expect(onError?.('x')).toBe(false)
    expect(onError?.('x')).toBe(true)

    await $simulation.load()
    expect(onError?.('x')).toBe(false)
    scope.stop()
  })

  it('should be pending while start or stop is in flight and send once', async () => {
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!
    await vi.advanceTimersByTimeAsync(0)

    let finish: (value: SimulationStatusPayload) => void = () => undefined
    vi.mocked(useApiCall).mockReturnValueOnce(
      new Promise<SimulationStatusPayload>((resolve) => {
        finish = resolve
      }),
    )
    const starting = $simulation.start()
    void $simulation.start()
    expect($simulation.isPending.value).toBe(true)
    expect(useApiCall).toHaveBeenCalledTimes(2)

    finish(running)
    await starting
    expect($simulation.isPending.value).toBe(false)
    scope.stop()
  })

  it('should start from the status it is given until its first poll', async () => {
    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation(running))!
    await vi.advanceTimersByTimeAsync(0)

    expect($simulation.status.value).toEqual(running)
    expect($simulation.lastUpdatedAt.value).toBeInstanceOf(Date)
    scope.stop()
  })

  it('should have no update time before a status arrived', () => {
    vi.mocked(useApiCall).mockReturnValue(new Promise(() => undefined))
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!

    expect($simulation.lastUpdatedAt.value).toBeNull()
    scope.stop()
  })

  it('should mark a failed poll and the time of the last good one', async () => {
    vi.setSystemTime(new Date('2026-10-16T18:00:00.000Z'))
    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    const scope = effectScope()
    const $simulation = scope.run(() => usePartySimulation())!
    await vi.advanceTimersByTimeAsync(0)
    expect($simulation.hasFailed.value).toBe(false)
    const updatedAt = $simulation.lastUpdatedAt.value

    vi.mocked(useApiCall).mockResolvedValueOnce(null)
    await vi.advanceTimersByTimeAsync(5000)
    expect($simulation.hasFailed.value).toBe(true)
    expect($simulation.lastUpdatedAt.value).toEqual(updatedAt)
    expect($simulation.status.value).toEqual(stopped)

    vi.mocked(useApiCall).mockResolvedValueOnce(stopped)
    await vi.advanceTimersByTimeAsync(5000)
    expect($simulation.hasFailed.value).toBe(false)
    expect($simulation.lastUpdatedAt.value).toEqual(
      new Date('2026-10-16T18:00:10.000Z'),
    )
    scope.stop()
  })
})
