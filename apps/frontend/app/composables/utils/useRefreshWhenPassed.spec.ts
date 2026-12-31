import { describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import useRefreshWhenPassed from './useRefreshWhenPassed'

const start = new Date('2026-12-23T20:00:00.000Z').getTime()

// a clock and a change time the spec moves by hand
const setup = (changeAt: number | null) => {
  const now = ref(new Date(start))
  const time = ref(changeAt)
  const refresh = vi.fn()
  useRefreshWhenPassed(time, now, refresh, 60_000)
  const tick = async (milliseconds: number) => {
    now.value = new Date(now.value.getTime() + milliseconds)
    await nextTick()
  }
  return { time, refresh, tick }
}

describe('useRefreshWhenPassed', () => {
  it('should not refresh before the time has come', async () => {
    const { refresh, tick } = setup(start + 30_000)

    await tick(29_000)

    expect(refresh).not.toHaveBeenCalled()
  })

  it('should not refresh without a time', async () => {
    const { refresh, tick } = setup(null)

    await tick(60 * 60_000)

    expect(refresh).not.toHaveBeenCalled()
  })

  it('should refresh once the time has passed, and once only', async () => {
    const { refresh, tick } = setup(start + 30_000)

    await tick(30_000)
    await tick(30_000)

    expect(refresh).toHaveBeenCalledTimes(1)
  })

  it('should try again after the retry delay while the answer names the same time', async () => {
    const { refresh, tick } = setup(start + 30_000)

    await tick(30_000)
    await tick(59_000)
    expect(refresh).toHaveBeenCalledTimes(1)

    await tick(1000)
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('should refresh at once for a new time that has passed', async () => {
    const { time, refresh, tick } = setup(start + 30_000)
    await tick(30_000)

    time.value = start + 40_000
    await tick(10_000)

    expect(refresh).toHaveBeenCalledTimes(2)
  })
})
