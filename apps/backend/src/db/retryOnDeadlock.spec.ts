import { describe, expect, it, vi } from 'vitest'
import retryOnDeadlock from './retryOnDeadlock'

// Drizzle wraps the driver's error in its own, as the cause
const deadlock = () =>
  new Error('Failed query', {
    cause: Object.assign(new Error('Deadlock found'), {
      code: 'ER_LOCK_DEADLOCK',
    }),
  })

describe('retryOnDeadlock', () => {
  it('runs the work again after a deadlock', async () => {
    const work = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(deadlock())
      .mockResolvedValueOnce(7)

    await expect(retryOnDeadlock(work)).resolves.toBe(7)
    expect(work).toHaveBeenCalledTimes(2)
  })

  it('gives up after the third deadlock', async () => {
    const error = deadlock()
    const work = vi.fn<() => Promise<number>>().mockRejectedValue(error)

    await expect(retryOnDeadlock(work)).rejects.toBe(error)
    expect(work).toHaveBeenCalledTimes(3)
  })

  it('throws any other error at once', async () => {
    const error = new Error('Failed query')
    const work = vi.fn<() => Promise<number>>().mockRejectedValue(error)

    await expect(retryOnDeadlock(work)).rejects.toBe(error)
    expect(work).toHaveBeenCalledTimes(1)
  })
})
