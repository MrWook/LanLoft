import { describe, expect, it, vi } from 'vitest'
import watchAgentOnline from './watchAgentOnline'

describe('watchAgentOnline', () => {
  it('should call onFlip once when the agent comes online and once when it goes offline', () => {
    let isOnline = false
    const onFlip = vi.fn()
    const check = watchAgentOnline(() => isOnline, onFlip)

    check()
    expect(onFlip).not.toHaveBeenCalled()

    isOnline = true
    check()
    check()
    expect(onFlip).toHaveBeenCalledOnce()

    isOnline = false
    check()
    expect(onFlip).toHaveBeenCalledTimes(2)
  })
})
