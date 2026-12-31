import {
  ITEM_TAGS,
  ItemTagKind,
} from '@repo/shared/src/api/general/orders/itemTags'

type ItemTag = (typeof ITEM_TAGS)[number]

// The order the kinds show in: what a person looks for first (the diet) comes before the allergens
export const ITEM_TAG_KIND_ORDER: readonly ItemTagKind[] = [
  ItemTagKind.DIET,
  ItemTagKind.CONTENT,
  ItemTagKind.ALLERGEN,
]

// An id the list doesn't know (a tag from a newer backend) is left out rather than shown without a label
export const shownTags = (tagIds: readonly number[]): ItemTag[] =>
  ITEM_TAGS.filter((tag) => tagIds.includes(tag.id)).sort(
    (a, b) =>
      ITEM_TAG_KIND_ORDER.indexOf(a.kind) -
        ITEM_TAG_KIND_ORDER.indexOf(b.kind) || a.id - b.id,
  )

export const tagsOfKind = (kind: ItemTagKind): ItemTag[] =>
  ITEM_TAGS.filter((tag) => tag.kind === kind)
