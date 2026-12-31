import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import debounce from './debounce'

describe('debounce', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('should call right away and ignore further calls within the wait time', () => {
    const func = vi.fn()
    const debounced = debounce(func, 100)

    debounced('first')
    debounced('second')
    vi.advanceTimersByTime(99)
    debounced('third')
    vi.advanceTimersByTime(500)

    expect(func).toHaveBeenCalledTimes(1)
    expect(func).toHaveBeenCalledWith('first')
  })

  it('should call right away again once the wait time passed', () => {
    const func = vi.fn()
    const debounced = debounce(func)

    debounced('first')
    vi.advanceTimersByTime(99)
    debounced('ignored')
    vi.advanceTimersByTime(100)
    debounced('second')

    expect(func.mock.calls).toEqual([['first'], ['second']])
  })

  it('should only call with the last arguments after the wait time when not immediate', () => {
    const func = vi.fn()
    const debounced = debounce(func, 100, false)

    debounced('first')
    vi.advanceTimersByTime(50)
    debounced('second')
    vi.advanceTimersByTime(99)

    expect(func).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)

    expect(func).toHaveBeenCalledTimes(1)
    expect(func).toHaveBeenCalledWith('second')
  })

  it.each([true, false])(
    'should keep this and every argument (immediate: %s)',
    (isImmediate) => {
      const calls: unknown[] = []
      const target = {
        value: 42,
        debounced: debounce(
          function (this: { value: number }, a: number, b: string) {
            calls.push([this.value, a, b])
          },
          100,
          isImmediate,
        ),
      }

      target.debounced(1, 'two')
      vi.runAllTimers()

      expect(calls).toEqual([[42, 1, 'two']])
    },
  )
})
