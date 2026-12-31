// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { unlockAudio } from '~/utils/playChime'
import audioUnlock from './audioUnlock.client'

vi.mock('~/utils/playChime')

describe('audioUnlock plugin', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('should start the audio once, with the first click or key press', () => {
    vi.stubGlobal('AudioContext', vi.fn())
    void audioUnlock(useNuxtApp())

    expect(unlockAudio).not.toHaveBeenCalled()
    window.dispatchEvent(new Event('pointerdown'))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    window.dispatchEvent(new Event('pointerdown'))

    expect(unlockAudio).toHaveBeenCalledOnce()
  })

  it('should start it with a key press as well', () => {
    vi.stubGlobal('AudioContext', vi.fn())
    void audioUnlock(useNuxtApp())

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))

    expect(unlockAudio).toHaveBeenCalledOnce()
  })

  it('should do nothing in a browser without Web Audio', () => {
    vi.stubGlobal('AudioContext', undefined)
    void audioUnlock(useNuxtApp())

    window.dispatchEvent(new Event('pointerdown'))

    expect(unlockAudio).not.toHaveBeenCalled()
  })
})
