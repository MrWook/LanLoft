import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import reloadWhenServerIsBack from './reloadWhenServerIsBack'

const httpError = (statusCode: number) => {
  return Object.assign(new Error(`HTTP ${statusCode}`), { statusCode })
}

describe('reloadWhenServerIsBack', () => {
  const reload = vi.fn()

  beforeEach(() => {
    reload.mockReset()
    vi.stubGlobal('window', { location: { reload } })
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('reloads after the first answer', async () => {
    vi.mocked($fetch).mockResolvedValue({})
    void reloadWhenServerIsBack()
    await vi.advanceTimersByTimeAsync(2000)

    expect(reload).toHaveBeenCalledOnce()
  })

  it('treats a network error as not back', async () => {
    vi.mocked($fetch).mockRejectedValue(new TypeError('fetch failed'))
    void reloadWhenServerIsBack()
    await vi.advanceTimersByTimeAsync(6000)

    expect($fetch).toHaveBeenCalledTimes(3)
    expect(reload).not.toHaveBeenCalled()
  })

  it.each([500, 502, 503, 504])('treats %i as not back', async (status) => {
    vi.mocked($fetch).mockRejectedValue(httpError(status))
    void reloadWhenServerIsBack()
    await vi.advanceTimersByTimeAsync(4000)

    expect($fetch).toHaveBeenCalledTimes(2)
    expect(reload).not.toHaveBeenCalled()
  })

  it.each([401, 403, 404])('treats %i as back', async (status) => {
    vi.mocked($fetch).mockRejectedValue(httpError(status))
    void reloadWhenServerIsBack()
    await vi.advanceTimersByTimeAsync(2000)

    expect(reload).toHaveBeenCalledOnce()
  })
})
