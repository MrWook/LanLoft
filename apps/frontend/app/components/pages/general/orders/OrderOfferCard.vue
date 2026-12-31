<template>
  <LayoutWidget
    :title="entry.name"
    :enable-content-actions="canOrder"
    wrap-title
    class="order-offer-card"
    data-testid="order-offer-card"
  >
    <template #widget-content>
      <!-- the name in the header describes the image; without the placeholder, an entry without one keeps no room for it -->
      <ImageWithFallback
        v-if="imageSrc"
        :src="imageSrc"
        alt=""
        cover
        height="140"
        class="mb-3"
        data-testid="order-offer-image"
      />
      <p
        v-if="entry.description"
        class="order-offer-card__description"
        data-testid="order-offer-description"
      >
        {{ entry.description }}
      </p>
      <div
        v-if="showTags && tags.length"
        class="order-offer-card__tags"
        data-testid="order-offer-tags"
      >
        <VChip
          v-for="tag in tags"
          :key="tag.id"
          :color="tag.kind === ItemTagKind.DIET ? 'success' : undefined"
          :prepend-icon="
            tag.kind === ItemTagKind.DIET ? dietIcon(tag.key) : undefined
          "
          size="x-small"
          variant="tonal"
          data-testid="order-offer-tag"
        >
          {{ $t(`pages.orders.tags.${tag.key}`) }}
        </VChip>
      </div>
      <ul v-if="contents.length" class="order-offer-card__contents">
        <li
          v-for="content in contents"
          :key="content.itemId"
          data-testid="order-offer-content"
        >
          {{ content.quantity }}× {{ content.name }}
        </li>
      </ul>
      <div class="order-offer-card__facts">
        <div class="order-offer-card__price">
          <strong
            :class="['text-h6', { 'text-primary': discount }]"
            data-testid="order-offer-price"
          >
            {{ $n(entry.price / 100, 'currency') }}
          </strong>
          <!-- the list price reads as struck out to a screen reader too, not as a second price -->
          <s
            v-if="discount"
            class="order-offer-card__list-price"
            :aria-label="
              $t('pages.orders.listPrice', {
                price: $n(discount.listPrice / 100, 'currency'),
              })
            "
            data-testid="order-offer-list-price"
          >
            {{ $n(discount.listPrice / 100, 'currency') }}
          </s>
          <VChip
            v-if="discount"
            color="primary"
            :prepend-icon="mdiTagOutline"
            size="small"
            variant="tonal"
            data-testid="order-offer-discount"
          >
            {{ discount.name }}
          </VChip>
        </div>
        <VChip
          v-if="available !== null"
          :color="isSoldOut ? 'error' : undefined"
          size="small"
          variant="tonal"
          data-testid="order-offer-stock"
        >
          {{
            isSoldOut
              ? $t('pages.orders.soldOut')
              : $t('pages.orders.stockLeft', { count: available })
          }}
        </VChip>
      </div>
    </template>
    <template #widget-content-action>
      <VSpacer />
      <VBtn
        color="primary"
        variant="flat"
        :prepend-icon="mdiCartPlus"
        :disabled="isSoldOut || disabled"
        data-testid="order-offer-add"
        @click="$emit('add')"
      >
        {{ $t('pages.orders.add') }}
      </VBtn>
    </template>
  </LayoutWidget>
</template>

<script lang="ts" setup>
import { mdiCartPlus, mdiLeaf, mdiSprout, mdiTagOutline } from '@mdi/js'
import ImageWithFallback from '~/components/common/ImageWithFallback.vue'
import type {
  OfferBundle,
  OfferItem,
} from '@repo/shared/src/api/general/orders/orderCatalog.schema'
import { ItemTagKind } from '@repo/shared/src/api/general/orders/itemTags'
import { type DietTagKey, shownTags } from '~/utils/itemTags'
import { OrderLineKind } from '@repo/shared/src/api/general/orders/orderTypes'
import type { EntryDiscount } from '~/utils/orderDiscounts'

interface Props {
  entry: OfferItem | OfferBundle
  kind: OrderLineKind
  // the discount that lowers the price now, null at the list price
  discount?: EntryDiscount | null
  // the viewer may put it in the cart
  canOrder: boolean
  // it can't be added for now, e.g. while the counter sells its cart
  disabled?: boolean
  // An entry without an image shows the placeholder. The counter turns it off, so its cards stay compact.
  showImagePlaceholder?: boolean
  // The tags show on the card. The counter turns them off: the staff knows the offer, and its cards stay compact.
  showTags?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  discount: null,
  disabled: false,
  showImagePlaceholder: true,
  showTags: true,
})
defineEmits<{
  add: []
}>()

const $config = useRuntimeConfig()

// The placeholder without an image, or null without the placeholder. One that fails to load shows the placeholder of
// ImageWithFallback.
const imageSrc = computed(() => {
  if (props.entry.imagePath) {
    return $config.public.publicUrl + props.entry.imagePath
  }
  return props.showImagePlaceholder ? $config.public.imageNotFound : null
})

// An item has a stock, a bundle has as many as the stock of its items allows, null: unlimited
const available = computed(() =>
  'stock' in props.entry ? props.entry.stock : props.entry.available,
)
const isSoldOut = computed(() => available.value === 0)

const tags = computed(() => shownTags(props.entry.tagIds))

// Only the diets have an icon, so the vegan tag doesn't pass for the vegetarian one by its colour alone
const DIET_ICONS: Record<DietTagKey, string> = {
  vegetarian: mdiLeaf,
  vegan: mdiSprout,
}
const dietIcon = (key: DietTagKey): string => DIET_ICONS[key]

const contents = computed(() =>
  props.kind === OrderLineKind.BUNDLE && 'contents' in props.entry
    ? props.entry.contents
    : [],
)
</script>

<style lang="scss" scoped>
.order-offer-card {
  // the actions stay at the bottom, so the buttons of a row line up
  display: flex;
  flex-direction: column;

  :deep(.v-card-text) {
    flex-grow: 1;
  }
}

.order-offer-card__description {
  // keeps the line breaks of the description
  white-space: pre-line;
}

.order-offer-card__tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 8px;
}

.order-offer-card__price {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.order-offer-card__list-price {
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.order-offer-card__contents {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.875rem;
  color: rgba(var(--v-theme-on-surface), var(--v-medium-emphasis-opacity));
}

.order-offer-card__facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
}
</style>
