import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import renderedAt from './renderedAt.server'

describe('renderedAt plugin', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-23T21:14:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should write the time of the render into the head', async () => {
    await renderedAt(useNuxtApp())

    expect(useHead).toHaveBeenCalledWith({
      meta: [
        { name: 'lanloft-rendered-at', content: '2026-12-23T21:14:00.000Z' },
      ],
    })
  })
})
