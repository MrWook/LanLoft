import { describe, expect, it } from 'vitest'
import toGameInformationSlug from './toGameInformationSlug'

describe('toGameInformationSlug', () => {
  it.each([
    ['Age of Empires II', 'age-of-empires-ii'],
    ['Warcraft III: Reforged', 'warcraft-iii-reforged'],
    ['C&C Red Alert 2', 'candc-red-alert-2'],
    ['Über Spiel', 'uber-spiel'],
  ])('should turn %s into %s', (name, slug) => {
    expect(toGameInformationSlug(name)).toBe(slug)
  })

  it('should give an empty slug for a name without a Latin letter or a digit', () => {
    expect(toGameInformationSlug('???')).toBe('')
    expect(toGameInformationSlug('日本語ゲーム')).toBe('')
  })

  it('should cut a slug to the length of its column without a trailing hyphen', () => {
    // every "&" grows to "and", so the slug is longer than the name, and the cut at 191 ends on a hyphen
    const slug = toGameInformationSlug(`xy ${'& '.repeat(94)}`)

    expect(slug).toBe(`xy${'-and'.repeat(47)}`)
  })
})
