import { describe, expect, it } from 'vitest'
import { ItemTagKind } from '@repo/shared/src/api/general/orders/itemTags'
import { ITEM_TAG_KIND_ORDER, shownTags, tagsOfKind } from './itemTags'

describe('itemTags', () => {
  describe('shownTags', () => {
    it('should sort the tags by kind and then by id', () => {
      expect(shownTags([11, 3, 2]).map((tag) => tag.key)).toEqual([
        'vegan',
        'caffeine',
        'milk',
      ])
    })

    it('should leave out an id that is no tag', () => {
      expect(shownTags([99])).toEqual([])
    })
  })

  describe('tagsOfKind', () => {
    it('should list the tags of a kind', () => {
      expect(tagsOfKind(ItemTagKind.DIET).map((tag) => tag.key)).toEqual([
        'vegetarian',
        'vegan',
      ])
    })
  })

  it('should order the kinds from diet to allergen', () => {
    expect(ITEM_TAG_KIND_ORDER).toEqual([
      ItemTagKind.DIET,
      ItemTagKind.CONTENT,
      ItemTagKind.ALLERGEN,
    ])
  })
})
