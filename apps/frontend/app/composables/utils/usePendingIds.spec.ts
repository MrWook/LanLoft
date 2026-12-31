import { describe, expect, it, vi } from 'vitest'
import usePendingIds from './usePendingIds'

const deferred = () => {
  const handle: { resolve: (value: boolean) => void } = {
    resolve: () => undefined,
  }
  const promise = new Promise<boolean>((resolve) => {
    handle.resolve = resolve
  })
  return {
    promise,
    resolve: (value: boolean) => {
      handle.resolve(value)
    },
  }
}

describe('usePendingIds', () => {
  it('should mark the key as pending while its action runs', async () => {
    const { isPending, run } = usePendingIds<number>()
    const request = deferred()

    const result = run(1, () => request.promise)

    expect(isPending(1)).toBe(true)
    expect(isPending(2)).toBe(false)
    request.resolve(true)
    await expect(result).resolves.toBe(true)
    expect(isPending(1)).toBe(false)
  })

  it('should not run the action a second time while the key is pending', async () => {
    const { run } = usePendingIds<number>()
    const request = deferred()
    const action = vi.fn(() => request.promise)

    const first = run(1, action)
    const second = run(1, action)

    await expect(second).resolves.toBe(false)
    expect(action).toHaveBeenCalledOnce()
    request.resolve(true)
    await first
  })

  it('should run the actions of different keys at once', async () => {
    const { isPending, run } = usePendingIds<string>()
    const first = deferred()
    const second = deferred()

    const firstResult = run('a', () => first.promise)
    const secondResult = run('b', () => second.promise)

    expect(isPending('a')).toBe(true)
    expect(isPending('b')).toBe(true)
    second.resolve(true)
    await secondResult
    expect(isPending('a')).toBe(true)
    expect(isPending('b')).toBe(false)
    first.resolve(false)
    await expect(firstResult).resolves.toBe(false)
  })

  it('should release the key when the action throws', async () => {
    const { isPending, run } = usePendingIds<number>()

    await expect(
      run(1, () => Promise.reject(new Error('failed'))),
    ).rejects.toThrow('failed')

    expect(isPending(1)).toBe(false)
  })

  it('should run the action again once the first run finished', async () => {
    const { run } = usePendingIds<number>()
    const action = vi.fn(() => Promise.resolve(true))

    await run(1, action)
    await run(1, action)

    expect(action).toHaveBeenCalledTimes(2)
  })
})
