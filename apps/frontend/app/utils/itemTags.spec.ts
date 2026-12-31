import { describe, expect, it } from 'vitest'
import { ItemTagKind } from '@repo/shared/src/api/general/orders/itemTags'
import {
  EMPTY_TAG_FILTER,
  ITEM_TAG_KIND_ORDER,
  matchesTagFilter,
  shownTags,
  tagSelectItems,
  tagsOfKind,
} from './itemTags'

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

  describe('tagSelectItems', () => {
    it('should put each kind under its own subheader, in the given order', () => {
      const items = tagSelectItems(
        [ItemTagKind.CONTENT, ItemTagKind.DIET],
        (key) => key,
      )

      expect(items.slice(0, 3)).toEqual([
        { type: 'subheader', title: 'pages.orders.tagKinds.content' },
        { title: 'pages.orders.tags.caffeine', value: 3 },
        { title: 'pages.orders.tags.alcohol', value: 4 },
      ])
      expect(items.at(-3)).toEqual({
        type: 'subheader',
        title: 'pages.orders.tagKinds.diet',
      })
      expect(items.at(-1)).toEqual({
        title: 'pages.orders.tags.vegan',
        value: 2,
      })
    })
  })

  describe('matchesTagFilter', () => {
    it('should match everything with the empty filter', () => {
      expect(matchesTagFilter([], EMPTY_TAG_FILTER)).toBe(true)
    })

    it('should meet vegetarian with vegan too', () => {
      const filter = { diets: [1], without: [] }

      expect(matchesTagFilter([2], filter)).toBe(true)
      expect(matchesTagFilter([], filter)).toBe(false)
    })

    it('should not meet vegan with vegetarian', () => {
      expect(matchesTagFilter([1], { diets: [2], without: [] })).toBe(false)
    })

    it('should refuse an entry with a tag that is left out', () => {
      const filter = { diets: [], without: [11] }

      expect(matchesTagFilter([2, 11], filter)).toBe(false)
      expect(matchesTagFilter([2], filter)).toBe(true)
    })

    it('should need every diet and none of the left out tags', () => {
      expect(matchesTagFilter([2, 4], { diets: [2], without: [4] })).toBe(false)
      expect(matchesTagFilter([2], { diets: [2], without: [4] })).toBe(true)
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
