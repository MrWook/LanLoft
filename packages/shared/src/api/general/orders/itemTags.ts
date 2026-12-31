import { Type } from '@fastify/type-provider-typebox'

// What a tag says about an item: a diet it fits, something it contains, or an allergen it holds
export enum ItemTagKind {
  DIET = 'diet',
  CONTENT = 'content',
  ALLERGEN = 'allergen',
}

// The tags have fixed ids, as the migration and the seed insert them and the orga can't define their own. A new tag is
// a code change: this list, the seed, a migration and the labels `orders.tags.<key>`.
export const ITEM_TAGS = [
  { id: 1, key: 'vegetarian', kind: ItemTagKind.DIET },
  { id: 2, key: 'vegan', kind: ItemTagKind.DIET },
  { id: 3, key: 'caffeine', kind: ItemTagKind.CONTENT },
  { id: 4, key: 'alcohol', kind: ItemTagKind.CONTENT },
  { id: 5, key: 'gluten', kind: ItemTagKind.ALLERGEN },
  { id: 6, key: 'crustaceans', kind: ItemTagKind.ALLERGEN },
  { id: 7, key: 'eggs', kind: ItemTagKind.ALLERGEN },
  { id: 8, key: 'fish', kind: ItemTagKind.ALLERGEN },
  { id: 9, key: 'peanuts', kind: ItemTagKind.ALLERGEN },
  { id: 10, key: 'soy', kind: ItemTagKind.ALLERGEN },
  { id: 11, key: 'milk', kind: ItemTagKind.ALLERGEN },
  { id: 12, key: 'nuts', kind: ItemTagKind.ALLERGEN },
  { id: 13, key: 'celery', kind: ItemTagKind.ALLERGEN },
  { id: 14, key: 'mustard', kind: ItemTagKind.ALLERGEN },
  { id: 15, key: 'sesame', kind: ItemTagKind.ALLERGEN },
  { id: 16, key: 'sulphites', kind: ItemTagKind.ALLERGEN },
  { id: 17, key: 'lupin', kind: ItemTagKind.ALLERGEN },
  { id: 18, key: 'molluscs', kind: ItemTagKind.ALLERGEN },
] as const

export type ItemTagKey = (typeof ITEM_TAGS)[number]['key']
export type ItemTagId = (typeof ITEM_TAGS)[number]['id']

const tagIdOf = (key: ItemTagKey): ItemTagId => {
  const tag = ITEM_TAGS.find((candidate) => candidate.key === key)
  if (!tag) {
    throw new Error(`Unknown item tag ${key}`)
  }
  return tag.id
}

export const VEGETARIAN_TAG_ID = tagIdOf('vegetarian')
export const VEGAN_TAG_ID = tagIdOf('vegan')

// TypeBox can't type a union mapped from an array as the union of the literals, since it only types a tuple of schemas.
// The ids therefore stay plain numbers in the type, like the offer's tagIds that the item dialog sends back.
export const itemTagIdsTypebox = Type.Array(
  Type.Unsafe<number>({
    type: 'integer',
    enum: ITEM_TAGS.map((tag) => tag.id),
  }),
  { uniqueItems: true },
)
