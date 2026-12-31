import { describe, expect, it } from 'vitest'
import agentFetchName from './agentFetchName'

const link = (name: string, url: string) => ({ name, filename: null, url })

describe('agentFetchName', () => {
  it('keeps the stored name of an upload', () => {
    expect(
      agentFetchName({ name: 'Game', filename: 'abc123.zip', url: null }),
    ).toBe('abc123.zip')
  })

  it('takes the decoded file name at the end of a link', () => {
    expect(
      agentFetchName(link('Game', 'https://cdn.example/dl/My%20Game.zip?x=1')),
    ).toBe('My Game.zip')
  })

  it('falls back to the title when the address ends in a folder', () => {
    expect(agentFetchName(link('Game', 'https://cdn.example/dl/'))).toBe('Game')
  })

  it.each([
    ['a title with a slash', 'Maps/Pack', 'https://cdn.example/', 'Maps_Pack'],
    ['a title ending in .part', 'Pack.part', 'https://cdn.example/', 'Pack'],
    ['a dotfile title', '.hidden', 'https://cdn.example/', 'hidden'],
  ])('makes %s into a plain name', (_label, name, url, expected) => {
    expect(agentFetchName(link(name, url))).toBe(expected)
  })

  it.each(['a.zip.part', '.meta.json', '.hidden', '%2e%2e%2Fevil'])(
    'does not use the unusable address name %s',
    (segment) => {
      const result = agentFetchName(
        link('Game', `https://cdn.example/${segment}`),
      )

      expect(result).toBe('Game')
    },
  )
})
