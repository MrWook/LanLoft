// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import playChime from '~/utils/playChime'
import useScreenChime from './useScreenChime'

const { resume } = vi.hoisted(() => ({ resume: vi.fn() }))

// the sound itself has its own spec, here it only matters whether it is asked for
vi.mock('~/utils/playChime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('~/utils/playChime')>()),
  default: vi.fn(),
}))

// jsdom has no Web Audio
class FakeAudioContext {
  resume = resume
}

describe('useScreenChime', () => {
  beforeEach(() => {
    vi.mocked(playChime).mockReset()
    resume.mockReset()
    resume.mockResolvedValue(undefined)
    vi.stubGlobal('AudioContext', FakeAudioContext)
  })

  it('should play only after the click', async () => {
    const { isUnlocked, unlock, play } = useScreenChime()

    await unlock()
    play()

    expect(resume).toHaveBeenCalledTimes(1)
    expect(isUnlocked.value).toBe(true)
    expect(playChime).toHaveBeenCalledTimes(1)
  })

  it('should stay silent without the click', () => {
    const { isUnlocked, play } = useScreenChime()

    expect(() => {
      play()
    }).not.toThrow()

    expect(isUnlocked.value).toBe(false)
    expect(playChime).not.toHaveBeenCalled()
  })

  it('should stay silent when the context cannot be resumed', async () => {
    resume.mockRejectedValue(new Error('blocked'))
    const { isUnlocked, unlock, play } = useScreenChime()

    await unlock()
    play()

    expect(isUnlocked.value).toBe(false)
    expect(playChime).not.toHaveBeenCalled()
  })
})
