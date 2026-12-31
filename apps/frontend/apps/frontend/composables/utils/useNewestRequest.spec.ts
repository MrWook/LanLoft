import { describe, expect, it, vi } from 'vitest'
import useNewestRequest from './useNewestRequest'

describe('useNewestRequest', () => {
  it('should pass on the answer of a request nothing overtook', async () => {
    const newestRequest = useNewestRequest()

    expect(await newestRequest(async () => 'first')).toBe('first')
    expect(await newestRequest(async () => 'second')).toBe('second')
  })

  it('should drop the answer of a request that a newer one overtook', async () => {
    const newestRequest = useNewestRequest()
    let answerOlder: (value: string) => void = vi.fn()
    const older = newestRequest(
      async () =>
        // eslint-disable-next-line compat/compat
        await new Promise<string>((resolve) => {
          answerOlder = resolve
        }),
    )

    expect(await newestRequest(async () => 'newer')).toBe('newer')
    answerOlder('older')
    expect(await older).toBeUndefined()
  })

  it('should keep the requests of two instances apart', async () => {
    const first = useNewestRequest()
    const second = useNewestRequest()
    let answer: (value: string) => void = vi.fn()
    const pending = first(
      async () =>
        // eslint-disable-next-line compat/compat
        await new Promise<string>((resolve) => {
          answer = resolve
        }),
    )

    await second(async () => 'other')
    answer('own')
    expect(await pending).toBe('own')
  })
})
