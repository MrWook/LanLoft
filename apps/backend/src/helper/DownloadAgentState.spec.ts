import { describe, expect, it } from 'vitest'
import DownloadAgentState from './DownloadAgentState'

describe('DownloadAgentState', () => {
  it('should know nothing before a report', () => {
    const state = new DownloadAgentState()

    expect(state.statusOf(1)).toBeNull()
    expect(state.looseFiles()).toEqual([])
    expect(state.freeBytes()).toBeNull()
    expect(state.roles()).toEqual([])
    expect(state.publicUrl).toBeNull()
  })

  it('should keep only the last report', () => {
    const state = new DownloadAgentState()
    state.receive({
      roles: ['downloads', 'poll'],
      publicUrl: 'http://a',
      downloads: [{ downloadId: 1, status: 'ready', bytes: 5 }],
      looseFiles: [{ name: 'a', size: 1 }],
      freeBytes: 9,
    })
    state.receive({
      roles: ['downloads'],
      publicUrl: 'http://b',
      downloads: [{ downloadId: 2, status: 'noSpace', bytes: 0 }],
      looseFiles: [],
      freeBytes: 3,
    })

    expect(state.statusOf(1)).toBeNull()
    expect(state.statusOf(2)).toEqual({ status: 'noSpace', bytes: 0 })
    expect(state.looseFiles()).toEqual([])
    expect(state.freeBytes()).toBe(3)
    expect(state.roles()).toEqual(['downloads'])
    expect(state.publicUrl).toBe('http://b')
  })
})
