<template>
  <div class="data-table-cards">
    <!-- once above both, so a bar in it exists only once on the page -->
    <div v-if="$slots.top" class="data-table-cards__top">
      <slot name="top" />
    </div>
    <!-- by CSS instead of useDisplay, so the server renders the one that fits as well -->
    <div class="d-none d-md-block" data-testid="data-table">
      <VDataTable
        v-bind="$attrs"
        v-model="selected"
        v-model:sort-by="sortBy"
        v-model:page="page"
        :headers="headers"
        :items="items"
        :item-value="itemValue"
        :items-per-page="itemsPerPage"
        :search="search"
        :show-select="showSelect"
        :loading="loading"
        :no-data-text="noDataText"
      >
        <template v-for="name in tableSlots" #[name]="slotProps">
          <slot :name="name" v-bind="slotProps ?? {}" />
        </template>
      </VDataTable>
    </div>
    <!-- a wrapper of its own, the display of the iterator's root would override d-md-none -->
    <div class="d-md-none" data-testid="data-table-cards">
      <VDataIterator
        v-model="selected"
        v-model:sort-by="sortBy"
        v-model:page="page"
        :items="items"
        :item-value="itemValue"
        :items-per-page="itemsPerPage"
        :search="search"
        :filter-keys="headers.map((header) => header.key)"
        :custom-key-sort="customKeySort"
        :loading="loading"
      >
        <template #loader>
          <VProgressLinear indeterminate color="primary" />
          <p class="data-table-cards__empty text-medium-emphasis">
            {{ t('$vuetify.dataIterator.loadingText') }}
          </p>
        </template>
        <template #default="{ items: entries, isSelected, toggleSelect }">
          <ul class="data-table-cards__list">
            <li
              v-for="entry in entries"
              :key="String(entry.value)"
              class="data-table-cards__card"
              data-testid="data-table-card"
            >
              <div class="data-table-cards__head">
                <VCheckboxBtn
                  v-if="showSelect"
                  :model-value="isSelected(entry)"
                  :aria-label="String(entry.raw[titleHeader.key])"
                  density="compact"
                  class="flex-grow-0"
                  @update:model-value="toggleSelect(entry)"
                />
                <div class="data-table-cards__title">
                  <slot :name="`item.${titleHeader.key}`" :item="entry.raw">
                    {{ entry.raw[titleHeader.key] }}
                  </slot>
                </div>
                <div v-if="hasActions" class="data-table-cards__actions">
                  <slot name="item.actions" :item="entry.raw" />
                </div>
              </div>
              <dl v-if="fields.length" class="data-table-cards__fields">
                <div v-for="header in fields" :key="header.key">
                  <dt>{{ header.title }}</dt>
                  <dd>
                    <slot :name="`item.${header.key}`" :item="entry.raw">
                      {{ entry.raw[header.key] }}
                    </slot>
                  </dd>
                </div>
              </dl>
            </li>
          </ul>
        </template>
        <template #no-data>
          <p class="data-table-cards__empty text-medium-emphasis">
            {{ noDataText ?? t('$vuetify.noDataText') }}
          </p>
        </template>
        <template #footer="{ pageCount }">
          <VPagination
            v-if="pageCount > 1"
            v-model="page"
            :length="pageCount"
            :total-visible="5"
            density="compact"
            class="mt-2"
          />
        </template>
      </VDataIterator>
    </div>
  </div>
</template>

<script
  lang="ts"
  setup
  generic="Item extends Record<string, any>, Value = unknown"
>
import { useLocale } from 'vuetify'
import type { DataTableHeader } from '~/types'
import { itemsPerPage as defaultItemsPerPage } from '~/utils/fitsOnFirstPage'

// A VDataTable that turns into a list of cards on a phone, where its columns would run off the screen. Both get the
// same item.<key> slots: a card shows the first titled column as its title, the actions next to it, and the other
// titled columns as label and value below. A column without a title (an image) is decoration and left out of the card.
interface Props {
  headers: DataTableHeader[]
  items: Item[]
  itemValue: string
  itemsPerPage?: number
  search?: string
  showSelect?: boolean
  // the column a card shows as its title, the first titled one by default
  titleKey?: string
  // props of their own instead of $attrs, so the cards follow them too and a phone does not say "no data" while
  // the items are still on their way
  loading?: boolean
  noDataText?: string
}

defineOptions({ inheritAttrs: false })

const props = withDefaults(defineProps<Props>(), {
  itemsPerPage: defaultItemsPerPage,
  search: undefined,
  showSelect: false,
  titleKey: undefined,
  loading: false,
  noDataText: undefined,
})

// the selection, the sorting and the page are shared, so turning the phone keeps them
const selected = defineModel<Value[]>({ default: () => [] })
const sortBy = defineModel<{ key: string; order?: 'asc' | 'desc' }[]>(
  'sortBy',
  { default: () => [] },
)
const page = ref(1)

const slots = useSlots()
const { t } = useLocale()

// the top slot is rendered once above both views
const tableSlots = computed(() =>
  Object.keys(slots).filter((name) => name !== 'top'),
)

const actionsKey = 'actions'
const hasActions = computed(() =>
  props.headers.some((header) => header.key === actionsKey),
)
const titledHeaders = computed(() =>
  props.headers.filter((header) => header.title && header.key !== actionsKey),
)
const titleHeader = computed(
  () =>
    titledHeaders.value.find((header) => header.key === props.titleKey) ??
    titledHeaders.value[0],
)
const fields = computed(() =>
  titledHeaders.value.filter((header) => header !== titleHeader.value),
)

// the iterator knows no headers, so it gets their sort functions by key
const customKeySort = computed(() =>
  Object.fromEntries(
    props.headers.flatMap((header) =>
      header.sort ? [[header.key, header.sort]] : [],
    ),
  ),
)
</script>

<style lang="scss" scoped>
.data-table-cards__top {
  background: rgb(var(--v-theme-surface));
}

.data-table-cards__list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 0;
  list-style: none;
}

.data-table-cards__top + .d-md-none .data-table-cards__list {
  margin-top: 8px;
}

.data-table-cards__card {
  padding: 12px 16px;
  background: rgb(var(--v-theme-surface));
  border: var(--arena-seam);
  border-radius: var(--arena-radius);
}

.data-table-cards__head {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 28px;
}

.data-table-cards__title {
  flex: 1 1 auto;
  min-width: 0;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.data-table-cards__actions {
  display: flex;
  flex: 0 0 auto;
  gap: 4px;
  margin-inline-end: -4px;
}

// label and value side by side, the labels in the look of the table's headers
.data-table-cards__fields {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 16px;
  align-items: center;
  margin-top: 8px;

  > div {
    display: contents;
  }

  dt {
    font-family: var(--v-font-heading);
    font-size: 0.75rem;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgb(var(--v-theme-dim));
  }

  dd {
    min-width: 0;
    margin: 0;
    overflow-wrap: anywhere;
  }
}

.data-table-cards__empty {
  padding: 16px;
  text-align: center;
}
</style>
