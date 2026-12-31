import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

interface FakeNode {
  connectedTo?: FakeNode
}

interface FakeOscillator extends FakeNode {
  frequency: { value: number }
  startedAt?: number
  stoppedAt?: number
}

interface FakeGain extends FakeNode {
  // the volume over time, in the order the chime set it
  volume: { value: number; at: number }[]
}

// Records what the chime sets up instead of playing it, jsdom has no Web Audio
class FakeAudioContext {
  static created: FakeAudioContext[] = []
  currentTime = 5
  state: 'suspended' | 'running' = 'running'
  destination: FakeNode = {}
  oscillators: FakeOscillator[] = []
  gains: FakeGain[] = []
  resume = vi.fn(async () => {
    this.state = 'running'
  })

  constructor() {
    FakeAudioContext.created.push(this)
  }

  createOscillator() {
    const oscillator: FakeOscillator = {
      frequency: { value: 440 },
      connect: (node: FakeNode) => {
        oscillator.connectedTo = node
        return node
      },
      start: (at: number) => {
        oscillator.startedAt = at
      },
      stop: (at: number) => {
        oscillator.stoppedAt = at
      },
    } as FakeOscillator
    this.oscillators.push(oscillator)
    return oscillator
  }

  createGain() {
    const gain: FakeGain = {
      volume: [],
      connect: (node: FakeNode) => {
        gain.connectedTo = node
        return node
      },
      gain: {
        setValueAtTime: (value: number, at: number) => {
          gain.volume.push({ value, at })
        },
        exponentialRampToValueAtTime: (value: number, at: number) => {
          gain.volume.push({ value, at })
        },
      },
    } as FakeGain
    this.gains.push(gain)
    return gain
  }
}

// A fresh module for every test, it keeps its audio context between two chimes
const importPlayChime = async () => {
  return (await import('./playChime')).default
}

describe('playChime', () => {
  beforeEach(() => {
    vi.resetModules()
    FakeAudioContext.created = []
    vi.stubGlobal('AudioContext', FakeAudioContext)
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should play a higher tone, then a lower one', async () => {
    const playChime = await importPlayChime()

    playChime()

    const [context] = FakeAudioContext.created
    const [first, second] = context.oscillators
    expect(context.oscillators).toHaveLength(2)
    expect(first.startedAt).toBeGreaterThanOrEqual(context.currentTime)
    expect(second.startedAt).toBeGreaterThan(first.startedAt!)
    expect(second.frequency.value).toBeLessThan(first.frequency.value)
  })

  it('should play every tone through the speakers', async () => {
    const playChime = await importPlayChime()

    playChime()

    const [context] = FakeAudioContext.created
    for (const oscillator of context.oscillators) {
      expect(oscillator.connectedTo?.connectedTo).toBe(context.destination)
    }
  })

  it('should fade every tone out before it stops', async () => {
    const playChime = await importPlayChime()

    playChime()

    const [context] = FakeAudioContext.created
    context.oscillators.forEach((oscillator, index) => {
      const { volume } = context.gains[index]
      const fadedOut = volume.at(-1)!
      expect(oscillator.connectedTo).toBe(context.gains[index])
      expect(fadedOut.value).toBeLessThan(0.001)
      expect(Math.max(...volume.map(({ value }) => value))).toBeGreaterThan(0.1)
      expect(oscillator.stoppedAt).toBeGreaterThanOrEqual(fadedOut.at)
    })
  })

  it('should play every chime in the same audio context', async () => {
    const playChime = await importPlayChime()

    playChime()
    playChime()

    expect(FakeAudioContext.created).toHaveLength(1)
    expect(FakeAudioContext.created[0].oscillators).toHaveLength(4)
  })

  it('should resume an audio context the browser started suspended', async () => {
    const playChime = await importPlayChime()

    playChime()

    expect(FakeAudioContext.created[0].resume).toHaveBeenCalled()
  })

  it('should start the audio context ahead of the first sound', async () => {
    const { unlockAudio, default: playChime } = await import('./playChime')

    unlockAudio()
    playChime()

    expect(FakeAudioContext.created).toHaveLength(1)
    expect(FakeAudioContext.created[0].resume).toHaveBeenCalledTimes(2)
  })
})
