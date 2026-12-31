import { describe, expect, it, vi } from 'vitest'
import { skipWhileRunning } from './skipWhileRunning'

describe('skipWhileRunning', () => {
  it('skips a tick while a round runs', async () => {
    let finishRound: (() => void) | undefined
    const round = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finishRound = resolve
        }),
    )
    const tick = skipWhileRunning(round)

    const first = tick()
    await tick()
    expect(round).toHaveBeenCalledTimes(1)

    finishRound?.()
    await first
    const third = tick()
    expect(round).toHaveBeenCalledTimes(2)
    finishRound?.()
    await third
  })
})
