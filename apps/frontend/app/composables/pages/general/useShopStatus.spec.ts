// vueuse starts its timers in the browser only
// @vitest-environment jsdom
import { nextTick } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import useSettings from '~/composables/useSettings'
import pollInterval from '~/utils/pollInterval'
import useShopStatus from './useShopStatus'

describe('useShopStatus', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-16T09:59:58Z'))
    const { settings } = useSettings()
    settings.value.config.timeZone = 'UTC'
    settings.value.config.shopClosed = false
    settings.value.config.shopClosedReason = ''
    settings.value.config.shopReopensAt = ''
    settings.value.config.shopOpeningHours = '10:00-18:00'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should end a refusal at the next tick that finds the shop open by its hours', async () => {
    const { isClosed, markRefused } = useShopStatus()
    expect(isClosed.value).toBe(true)

    // the clock of the page is behind: the shop is closed by the hours, so the refusal changes nothing
    markRefused()
    await vi.advanceTimersByTimeAsync(1_000)
    expect(isClosed.value).toBe(true)

    await vi.advanceTimersByTimeAsync(pollInterval)
    await nextTick()
    expect(isClosed.value).toBe(false)
  })

  it('should end a refusal when a setting changes', async () => {
    const { settings } = useSettings()
    settings.value.config.shopOpeningHours = '00:00-23:59'
    const { isClosed, markRefused } = useShopStatus()
    markRefused()
    expect(isClosed.value).toBe(true)

    settings.value.config.shopClosedReason = 'Pizza is late'
    await nextTick()

    expect(isClosed.value).toBe(false)
  })

  it('should end a refusal when an order is placed', () => {
    const { settings } = useSettings()
    settings.value.config.shopOpeningHours = '00:00-23:59'
    const { isClosed, markRefused, clearRefused } = useShopStatus()
    markRefused()
    expect(isClosed.value).toBe(true)

    clearRefused()

    expect(isClosed.value).toBe(false)
  })
})
