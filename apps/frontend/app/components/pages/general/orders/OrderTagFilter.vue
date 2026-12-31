<template>
  <div
    class="d-flex flex-wrap align-center ga-4"
    data-testid="order-tag-filter"
  >
    <VChipGroup
      :model-value="model.diets"
      multiple
      color="primary"
      :aria-label="$t('pages.orders.filter.diets')"
      data-testid="order-tag-filter-diets"
      @update:model-value="onDiets"
    >
      <VChip
        v-for="tag in dietTags"
        :key="tag.id"
        :value="tag.id"
        filter
        variant="outlined"
      >
        {{ $t(`pages.orders.tags.${tag.key}`) }}
      </VChip>
    </VChipGroup>
    <VAutocomplete
      :model-value="model.without"
      :label="$t('pages.orders.filter.without')"
      :items="withoutItems"
      multiple
      chips
      closable-chips
      hide-details
      density="compact"
      class="order-tag-filter-without"
      @update:model-value="onWithout"
    />
  </div>
</template>

<script lang="ts" setup>
import { ItemTagKind } from '@repo/shared/src/api/general/orders/itemTags'
import { type TagFilter, tagsOfKind } from '~/utils/itemTags'

const model = defineModel<TagFilter>({ required: true })

const $i18n = useI18n()

const dietTags = tagsOfKind(ItemTagKind.DIET)
// What a person leaves out: the contents, then the allergens, each under its own subheader
const withoutItems = computed(() =>
  [ItemTagKind.CONTENT, ItemTagKind.ALLERGEN].flatMap((kind) => [
    {
      type: 'subheader' as const,
      title: $i18n.t(`pages.orders.tagKinds.${kind}`),
    },
    ...tagsOfKind(kind).map((tag) => ({
      title: $i18n.t(`pages.orders.tags.${tag.key}`),
      value: tag.id,
    })),
  ]),
)

const onDiets = (diets: readonly number[]) => {
  model.value = { ...model.value, diets }
}
const onWithout = (without: readonly number[]) => {
  model.value = { ...model.value, without }
}
</script>

<style lang="scss" scoped>
.order-tag-filter-without {
  min-width: 240px;
  max-width: 480px;
  flex: 1 1 240px;
}
</style>
