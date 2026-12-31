<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.ordersAdmin.items.header')"
    :edit-title="$t('pages.ordersAdmin.items.editHeader')"
    :is-edit="isEdit"
    :is-loading="isSaving"
    @save="onSubmit"
    @edit="onSubmit"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.ordersAdmin.items.name')"
            :counter="ORDER_NAME_MAX_LENGTH"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.ordersAdmin.items.description')"
            :counter="ORDER_DESCRIPTION_MAX_LENGTH"
            :maxlength="ORDER_DESCRIPTION_MAX_LENGTH"
            rows="2"
            auto-grow
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.price"
            name="price"
            type="number"
            step="0.01"
            min="0"
            :label="$t('pages.ordersAdmin.items.price')"
            :rules="[rulePrice]"
          />
        </VCol>
        <VCol cols="12" sm="6">
          <VTextField
            v-model="model.stock"
            name="stock"
            type="number"
            min="0"
            :label="$t('pages.ordersAdmin.items.stock')"
            :hint="$t('pages.ordersAdmin.items.stockHint')"
            :rules="[ruleStock]"
            persistent-hint
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.minStock"
            name="minStock"
            type="number"
            min="0"
            :label="$t('pages.ordersAdmin.items.minStock')"
            :hint="$t('pages.ordersAdmin.items.minStockHint')"
            :rules="[ruleStock]"
            persistent-hint
          />
        </VCol>
        <VCol cols="12">
          <VAutocomplete
            v-model="model.tagIds"
            name="tagIds"
            :label="$t('pages.orders.itemTags')"
            :items="tagItems"
            multiple
            chips
            closable-chips
          />
        </VCol>
        <VCol cols="12">
          <VSwitch
            v-model="model.isActive"
            name="isActive"
            color="primary"
            :label="$t('pages.ordersAdmin.items.isActive')"
            hide-details="auto"
          />
        </VCol>
        <VCol cols="12">
          <VFileInput
            v-model="model.image"
            name="image"
            :label="$t('pages.ordersAdmin.items.image')"
            accept="image/png,image/jpeg,image/webp"
          />
        </VCol>
        <VCol v-if="data?.imagePath" cols="12">
          <!-- a chosen image replaces the old one anyway -->
          <VCheckbox
            v-model="model.removeImage"
            name="removeImage"
            :label="$t('pages.ordersAdmin.items.removeImage')"
            :disabled="Boolean(model.image)"
            hide-details
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parsePriceInput } from '~/utils/orderPrice'
import { ITEM_TAG_KIND_ORDER, tagsOfKind } from '~/utils/itemTags'
import type {
  AdminOrderItem,
  OrderItemBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  ORDER_DESCRIPTION_MAX_LENGTH,
  ORDER_NAME_MAX_LENGTH,
  ORDER_PRICE_MAX,
  ORDER_STOCK_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  modelValue: boolean
  // null adds an item
  data: AdminOrderItem | null
}

// The price and the stock are the texts of their number fields
interface ItemForm {
  name: string
  description: string
  // in euros
  price: string
  // empty for no limit
  stock: string
  // empty for no alert
  minStock: string
  isActive: boolean
  tagIds: number[]
  image: File | null
  removeImage: boolean
}

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  'saved': []
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $catalog = useOrderCatalogAdmin()

const isEdit = computed(() => {
  return Boolean(props.data)
})

const createForm = (): ItemForm =>
  props.data
    ? {
        name: props.data.name,
        description: props.data.description,
        price: formatPriceInput(props.data.price),
        stock: props.data.stock === null ? '' : String(props.data.stock),
        minStock:
          props.data.minStock === null ? '' : String(props.data.minStock),
        isActive: props.data.isActive,
        tagIds: [...props.data.tagIds],
        image: null,
        removeImage: false,
      }
    : {
        name: '',
        description: '',
        price: '',
        stock: '',
        minStock: '',
        isActive: true,
        tagIds: [],
        image: null,
        removeImage: false,
      }
// Each kind of tag sits under its own subheader
const tagItems = computed(() =>
  ITEM_TAG_KIND_ORDER.flatMap((kind) => [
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
const model = ref<ItemForm>(createForm())
// The stock the form was filled with: orders and restocks change it while the dialog is open, and a live update may
// refresh the item, so the edit sends this one for the server to tell a stock left alone from a changed one
const loadedStock = ref(props.data?.stock ?? null)

// The form shows the item whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
    loadedStock.value = props.data?.stock ?? null
  }
})

// Validation: the limits of the shared schema, so a value the backend refuses is refused here
const priceLimits = { min: 0, max: ORDER_PRICE_MAX / 100 }
const stockLimits = { min: 0, max: ORDER_STOCK_MAX }

// the backend refuses a name of only spaces as well
const ruleName = (value: string) =>
  value.trim() === '' ? $i18n.t('form.validation.required') : true
const rulePrice = (value: string) => {
  if (value.trim() === '') {
    return $i18n.t('form.validation.required')
  }
  const price = parsePriceInput(value)
  return price !== null && price <= ORDER_PRICE_MAX
    ? true
    : $i18n.t('pages.ordersAdmin.validation.priceInvalid', priceLimits)
}
// null for anything but a whole number in range, an empty field included: that one is no limit, which the caller checks
const parseStock = (value: string): number | null => {
  const text = value.trim()
  return /^\d+$/.test(text) && Number(text) <= ORDER_STOCK_MAX
    ? Number(text)
    : null
}
const ruleStock = (value: string) => {
  if (value.trim() === '' || parseStock(value) !== null) {
    return true
  }
  return $i18n.t('pages.ordersAdmin.validation.stockInvalid', stockLimits)
}

// null for a price, a stock or a minimum the rules refuse
const toBody = (): OrderItemBody | null => {
  const price = parsePriceInput(model.value.price)
  const stockText = model.value.stock.trim()
  // 0 is sold out, which is not what an empty field is
  const stock = stockText === '' ? null : parseStock(stockText)
  const minStockText = model.value.minStock.trim()
  const minStock = minStockText === '' ? null : parseStock(minStockText)
  if (
    price === null ||
    (stock === null && stockText !== '') ||
    (minStock === null && minStockText !== '')
  ) {
    return null
  }
  return {
    name: model.value.name.trim(),
    description: model.value.description.trim(),
    price,
    stock,
    minStock,
    isActive: model.value.isActive,
    tagIds: model.value.tagIds,
  }
}

// The button is disabled while the requests are on their way, so a second click can't add the item twice
const isSaving = ref(false)
const onSubmit = async () => {
  const body = toBody()
  // the rules refuse it before, this keeps a bypassed validation from sending it
  if (!body) {
    return
  }
  isSaving.value = true
  try {
    const response = await $catalog.apiSaveItem(
      props.data ? { ...body, loadedStock: loadedStock.value } : body,
      props.data?.id,
    )
    if (!response) {
      return
    }
    // The item is saved whatever happens to its image, so the table shows it either way. The dialog closes, since
    // saving a new item again would add it twice.
    const { image, removeImage } = model.value
    if (image) {
      await $catalog.apiSetImage('items', response.id, image)
    } else if (removeImage) {
      await $catalog.apiRemoveImage('items', response.id)
    }
    $emit('saved')
    isDialogOpen.value = false
  } finally {
    isSaving.value = false
  }
}
</script>
