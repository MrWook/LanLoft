import { describe, expect, it } from 'vitest'
import type { ListDownloadsEntry } from '@repo/shared/src/api/general/downloads/listDownloads.schema'
import downloadMatches from './downloadMatches'

const download = (
  overrides: Partial<ListDownloadsEntry> = {},
): ListDownloadsEntry => ({
  id: 1,
  name: 'Map Pack',
  filePath: null,
  imagePath: '/files/maps.png',
  filename: null,
  imageName: 'maps.png',
  description: 'All maps of the tournament',
  url: null,
  size: null,
  checksum: null,
  fileSize: null,
  isAgentFile: false,
  lanUrl: null,
  lanStatus: null,
  categoryId: null,
  categoryName: null,
  categoryPosition: null,
  gameName: null,
  isMustHave: false,
  fetchCount: null,
  ...overrides,
})

describe('downloadMatches', () => {
  it('matches ignoring case and accents', () => {
    const entry = download({ name: 'Café Räumer', description: null })

    expect(downloadMatches(entry, 'CAFE')).toBe(true)
    expect(downloadMatches(entry, 'raumer')).toBe(true)
    expect(downloadMatches(download({ name: 'Cafe' }), 'café')).toBe(true)
    expect(downloadMatches(entry, 'tea')).toBe(false)
  })

  it('matches the description', () => {
    expect(downloadMatches(download(), 'tournament')).toBe(true)
  })

  it("matches by the game's name", () => {
    const entry = download({ gameName: 'Counter-Strike' })

    expect(downloadMatches(entry, 'counter')).toBe(true)
    expect(downloadMatches(download(), 'counter')).toBe(false)
  })

  it('matches by the category', () => {
    const entry = download({ categoryName: 'Patch' })

    expect(downloadMatches(entry, 'patch')).toBe(true)
    expect(downloadMatches(download(), 'patch')).toBe(false)
  })

  it('matches every download for a blank term', () => {
    expect(downloadMatches(download(), '')).toBe(true)
    expect(downloadMatches(download(), '   ')).toBe(true)
  })
})
