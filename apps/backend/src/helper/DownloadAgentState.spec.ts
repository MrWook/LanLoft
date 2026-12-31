import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import DownloadAgentState from './DownloadAgentState'
import { AGENT_OFFLINE_AFTER_MS } from './GamedigGameServerPoll'

const LINK = 'https://example.com/v1.2/setup.exe'
const held = { name: 'setup.exe', url: LINK, checksum: null }
const entry = (
  downloadId: number,
  status: 'ready' | 'fetching' | 'noSpace',
  bytes: number,
) => ({
  downloadId,
  status,
  bytes,
  name: 'setup.exe',
  source: LINK,
  checksum: null,
})

describe('DownloadAgentState', () => {
  it('should know nothing before a report', () => {
    const state = new DownloadAgentState()

    expect(state.statusOf(1, held)).toBeNull()
    expect(state.looseFiles()).toEqual([])
    expect(state.freeBytes()).toBeNull()
    expect(state.roles()).toEqual([])
    expect(state.publicUrl).toBeNull()
    expect(state.isReporting()).toBe(false)
  })

  it('should keep only the last report', () => {
    const state = new DownloadAgentState()
    state.receive({
      roles: ['downloads', 'poll'],
      publicUrl: 'http://a',
      downloads: [entry(1, 'ready', 5)],
      looseFiles: [{ name: 'a', size: 1 }],
      freeBytes: 9,
    })
    state.receive({
      roles: ['downloads'],
      publicUrl: 'http://b',
      downloads: [entry(2, 'noSpace', 0)],
      looseFiles: [],
      freeBytes: 3,
    })

    expect(state.statusOf(1, held)).toBeNull()
    expect(state.statusOf(2, held)).toEqual({ status: 'noSpace', bytes: 0 })
    expect(state.looseFiles()).toEqual([])
    expect(state.freeBytes()).toBe(3)
    expect(state.roles()).toEqual(['downloads'])
    expect(state.publicUrl).toBe('http://b')
  })

  describe('an entry made for another source', () => {
    const report = (
      state: DownloadAgentState,
      checksum: string | null = 'AB12',
    ) => {
      state.receive({
        roles: ['downloads'],
        publicUrl: 'http://a',
        downloads: [{ ...entry(1, 'ready', 5), checksum }],
        looseFiles: [],
        freeBytes: 9,
      })
    }

    it('should count for the download it was made for, the checksum in any case', () => {
      const state = new DownloadAgentState()
      report(state)

      expect(state.statusOf(1, { ...held, checksum: 'ab12' })).toEqual({
        status: 'ready',
        bytes: 5,
      })
    })

    it.each([
      ['another link', { ...held, url: 'https://example.com/v1.3/setup.exe' }],
      ['another name', { ...held, name: 'setup-1.3.exe' }],
      ['another checksum', { ...held, checksum: 'cd34' }],
      ['no checksum any more', held],
    ])('should not count for %s', (_case, current) => {
      const state = new DownloadAgentState()
      report(state)

      expect(state.statusOf(1, current)).toBeNull()
    })

    // the source of an upload is the address the agent reached the backend by, so the name and the checksum decide
    it('should not compare the source of an upload', () => {
      const state = new DownloadAgentState()
      report(state)

      expect(
        state.statusOf(1, { name: 'setup.exe', url: null, checksum: 'AB12' }),
      ).toEqual({ status: 'ready', bytes: 5 })
    })
  })

  describe('the age of the report', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    const report = (state: DownloadAgentState) =>
      state.receive({
        roles: ['downloads'],
        publicUrl: 'http://a',
        downloads: [entry(1, 'ready', 5)],
        looseFiles: [{ name: 'a', size: 1 }],
        freeBytes: 9,
      })

    it('should forget the files of a report no round renewed, and keep the address and roles', () => {
      const state = new DownloadAgentState()
      report(state)

      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS)
      expect(state.isReporting()).toBe(true)
      vi.advanceTimersByTime(1)

      expect(state.isReporting()).toBe(false)
      expect(state.statusOf(1, held)).toBeNull()
      expect(state.looseFiles()).toEqual([])
      expect(state.freeBytes()).toBeNull()
      expect(state.publicUrl).toBe('http://a')
      expect(state.roles()).toEqual(['downloads'])
    })

    it('should take a report that comes back after it aged as a change', () => {
      const state = new DownloadAgentState()
      report(state)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      expect(report(state)).toBe(true)
      expect(state.statusOf(1, held)).toEqual({ status: 'ready', bytes: 5 })
    })

    it('should tell once the report aged, and not while rounds renew it', () => {
      const onForgotten = vi.fn()
      const state = new DownloadAgentState(onForgotten)
      report(state)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS - 1)
      report(state)
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS)

      expect(onForgotten).not.toHaveBeenCalled()

      vi.advanceTimersByTime(1)

      expect(onForgotten).toHaveBeenCalledOnce()
      expect(state.isReporting()).toBe(false)
    })

    it('should tell of a clear, but not of one without a report, and stop the aging', () => {
      const onForgotten = vi.fn()
      const state = new DownloadAgentState(onForgotten)
      state.clear()
      expect(onForgotten).not.toHaveBeenCalled()

      report(state)
      state.clear()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      expect(onForgotten).toHaveBeenCalledOnce()
    })

    it('should tell nothing after the aging stopped', () => {
      const onForgotten = vi.fn()
      const state = new DownloadAgentState(onForgotten)
      report(state)

      state.stopAging()
      vi.advanceTimersByTime(AGENT_OFFLINE_AFTER_MS + 1)

      expect(onForgotten).not.toHaveBeenCalled()
    })
  })

  it('should forget everything when cleared', () => {
    const state = new DownloadAgentState()
    state.receive({
      roles: ['downloads'],
      publicUrl: 'http://a',
      downloads: [entry(1, 'ready', 5)],
      looseFiles: [],
      freeBytes: 9,
    })

    state.clear()

    expect(state.isReporting()).toBe(false)
    expect(state.statusOf(1, held)).toBeNull()
    expect(state.publicUrl).toBeNull()
    expect(state.roles()).toEqual([])
  })
})
