// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'
import useServerClock from './useServerClock'

const deviceTime = new Date('2019-11-22T13:00:00.000Z')

const mountComposable = () => {
  let clock!: ReturnType<typeof useServerClock>
  mount(
    defineComponent({
      setup() {
        clock = useServerClock()
        return () => h('div')
      },
    }),
  )
  return clock
}

describe('useServerClock', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] })
    vi.setSystemTime(deviceTime)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('counts with the device clock until the server time is known', () => {
    const clock = mountComposable()

    expect(clock.now.value).toEqual(deviceTime)
    expect(clock.offset.value).toBe(0)
  })

  it('follows the server clock once an answer carried it', async () => {
    const clock = mountComposable()

    // the server is two hours ahead of the kiosk
    clock.sync('2019-11-22T15:00:00.000Z')

    expect(clock.offset.value).toBe(2 * 60 * 60_000)
    expect(clock.now.value.toISOString()).toBe('2019-11-22T15:00:00.000Z')
    expect(clock.deviceNow.value).toEqual(deviceTime)
    await vi.advanceTimersByTimeAsync(5000)
    expect(clock.now.value.toISOString()).toBe('2019-11-22T15:00:05.000Z')
  })

  it('keeps the offset on a server time it cannot read', () => {
    const clock = mountComposable()
    clock.sync('2019-11-22T12:00:00.000Z')

    clock.sync('not a date')

    expect(clock.offset.value).toBe(-60 * 60_000)
  })
})
