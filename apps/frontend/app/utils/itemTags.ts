import {
  ITEM_TAGS,
  ItemTagKind,
  VEGAN_TAG_ID,
  VEGETARIAN_TAG_ID,
} from '@repo/shared/src/api/general/orders/itemTags'

type ItemTag = (typeof ITEM_TAGS)[number]
export type DietTagKey = Extract<ItemTag, { kind: ItemTagKind.DIET }>['key']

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

export type TagSelectItem =
  | { readonly type: 'subheader'; readonly title: string }
  | { readonly title: string; readonly value: number }

// The tags of the given kinds for a select, each kind under its own subheader
export const tagSelectItems = (
  kinds: readonly ItemTagKind[],
  t: (key: string) => string,
): TagSelectItem[] =>
  kinds.flatMap((kind) => [
    {
      type: 'subheader' as const,
      title: t(`pages.orders.tagKinds.${kind}`),
    },
    ...tagsOfKind(kind).map((tag) => ({
      title: t(`pages.orders.tags.${tag.key}`),
      value: tag.id,
    })),
  ])

export interface TagFilter {
  readonly diets: readonly number[]
  readonly without: readonly number[]
}

export const EMPTY_TAG_FILTER: TagFilter = { diets: [], without: [] }

// An all-vegan entry carries only the vegan tag, so vegetarian is met by vegan as well
const hasDiet = (tagIds: readonly number[], diet: number) =>
  tagIds.includes(diet) ||
  (diet === VEGETARIAN_TAG_ID && tagIds.includes(VEGAN_TAG_ID))

export const matchesTagFilter = (
  tagIds: readonly number[],
  filter: TagFilter,
): boolean =>
  filter.diets.every((diet) => hasDiet(tagIds, diet)) &&
  !filter.without.some((tagId) => tagIds.includes(tagId))
