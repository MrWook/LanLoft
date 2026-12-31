import { describe, expect, it } from 'vitest'
import {
  ITEM_TAGS,
  ItemTagKind,
  VEGAN_TAG_ID,
  VEGETARIAN_TAG_ID,
} from './itemTags'

describe('ITEM_TAGS', () => {
  it('has the ids 1 to 18 in order', () => {
    expect(ITEM_TAGS.map((tag) => tag.id)).toEqual(
      Array.from({ length: 18 }, (_, index) => index + 1),
    )
  })

  it('has unique keys', () => {
    expect(new Set(ITEM_TAGS.map((tag) => tag.key)).size).toBe(18)
  })

  it('counts 2 diets, 2 contents and 14 allergens', () => {
    const countOf = (kind: ItemTagKind) =>
      ITEM_TAGS.filter((tag) => tag.kind === kind).length
    expect(countOf(ItemTagKind.DIET)).toBe(2)
    expect(countOf(ItemTagKind.CONTENT)).toBe(2)
    expect(countOf(ItemTagKind.ALLERGEN)).toBe(14)
  })

  it('names vegetarian and vegan', () => {
    expect(VEGETARIAN_TAG_ID).toBe(1)
    expect(VEGAN_TAG_ID).toBe(2)
  })
})
