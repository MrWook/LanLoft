import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeOscillator {
  type: string
  frequency: { value: number }
  startedAt?: number
  stoppedAt?: number
}

// Records what the blip sets up instead of playing it, jsdom has no Web Audio
class FakeAudioContext {
  static created: FakeAudioContext[] = []
  currentTime = 5
  destination = {}
  oscillators: FakeOscillator[] = []
  peaks: number[] = []
  resume = vi.fn(() => Promise.resolve())

  constructor() {
    FakeAudioContext.created.push(this)
  }

  createOscillator() {
    const oscillator: FakeOscillator & { connect: () => unknown } = {
      type: 'sine',
      frequency: { value: 440 },
      connect: () => ({ connect: vi.fn() }),
    }
    Object.defineProperty(oscillator, 'start', {
      value: (at: number) => {
        oscillator.startedAt = at
      },
    })
    Object.defineProperty(oscillator, 'stop', {
      value: (at: number) => {
        oscillator.stoppedAt = at
      },
    })
    this.oscillators.push(oscillator)
    return oscillator
  }

  createGain() {
    return {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: (value: number) => {
          this.peaks.push(value)
        },
      },
    }
  }
}

describe('playChatBlip', () => {
  beforeEach(() => {
    vi.resetModules()
    FakeAudioContext.created = []
    vi.stubGlobal('AudioContext', FakeAudioContext)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should play two rising notes within 0.2 s', async () => {
    const playChatBlip = (await import('./playChatBlip')).default

    playChatBlip()

    const [context] = FakeAudioContext.created
    const [first, second] = context.oscillators
    expect(context.oscillators).toHaveLength(2)
    expect(first.frequency.value).toBe(880)
    expect(second.frequency.value).toBe(1318.5)
    expect(first.type).toBe('sine')
    expect(first.startedAt).toBe(context.currentTime)
    expect(first.stoppedAt).toBeCloseTo(context.currentTime + 0.08)
    expect(second.startedAt).toBeCloseTo(context.currentTime + 0.1)
    expect(second.stoppedAt).toBeLessThanOrEqual(context.currentTime + 0.2)
    expect(Math.max(...context.peaks)).toBeLessThanOrEqual(0.15)
  })

  it('should share the audio context with the chime', async () => {
    const playChatBlip = (await import('./playChatBlip')).default
    const playChime = (await import('./playChime')).default

    playChatBlip()
    playChime()

    expect(FakeAudioContext.created).toHaveLength(1)
  })
})
