<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.ordersAdmin.bundles.header')"
    :edit-title="$t('pages.ordersAdmin.bundles.editHeader')"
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
            :label="$t('pages.ordersAdmin.bundles.name')"
            :counter="ORDER_NAME_MAX_LENGTH"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12">
          <VTextarea
            v-model="model.description"
            name="description"
            :label="$t('pages.ordersAdmin.bundles.description')"
            :counter="ORDER_DESCRIPTION_MAX_LENGTH"
            :maxlength="ORDER_DESCRIPTION_MAX_LENGTH"
            rows="2"
            auto-grow
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.price"
            name="price"
            type="number"
            step="0.01"
            min="0"
            :label="$t('pages.ordersAdmin.bundles.price')"
            :rules="[rulePrice]"
          />
        </VCol>
      </VRow>

      <fieldset class="bundle-dialog__contents">
        <legend class="text-subtitle-1 mb-2">
          {{ $t('pages.ordersAdmin.bundles.contents') }}
        </legend>
        <VRow v-for="content in model.contents" :key="content.key">
          <VCol cols="12" sm="7">
            <VSelect
              v-model="content.itemId"
              :name="`item${content.key}`"
              :items="items"
              item-title="name"
              item-value="id"
              :label="$t('pages.ordersAdmin.bundles.item')"
              :rules="[ruleItem]"
            />
          </VCol>
          <VCol cols="12" sm="5">
            <VTextField
              v-model="content.quantity"
              :name="`quantity${content.key}`"
              type="number"
              min="1"
              :max="ORDER_LINE_MAX_QUANTITY"
              :label="$t('pages.ordersAdmin.bundles.quantity')"
              :rules="[ruleQuantity]"
            >
              <template #append>
                <VBtn
                  :icon="mdiClose"
                  :aria-label="$t('pages.ordersAdmin.bundles.removeContent')"
                  density="compact"
                  variant="plain"
                  @click="removeContent(content.key)"
                />
              </template>
            </VTextField>
          </VCol>
        </VRow>
        <!-- a bundle without a row is refused, it has no field to say so -->
        <p
          v-if="!model.contents.length"
          class="text-error text-body-2 mb-2"
          role="alert"
        >
          {{ $t('pages.ordersAdmin.validation.contentsRequired') }}
        </p>
        <VBtn
          :prepend-icon="mdiPlus"
          :disabled="model.contents.length >= ORDER_BUNDLE_MAX_CONTENTS"
          variant="text"
          @click="addContent"
        >
          {{ $t('pages.ordersAdmin.bundles.addContent') }}
        </VBtn>
      </fieldset>

      <VRow class="mt-0">
        <VCol cols="12">
          <VSwitch
            v-model="model.isActive"
            name="isActive"
            color="primary"
            :label="$t('pages.ordersAdmin.bundles.isActive')"
            hide-details="auto"
          />
        </VCol>
        <VCol cols="12">
          <VFileInput
            v-model="model.image"
            name="image"
            :label="$t('pages.ordersAdmin.bundles.image')"
            accept="image/png,image/jpeg,image/webp"
          />
        </VCol>
        <VCol v-if="data?.imagePath" cols="12">
          <!-- a chosen image replaces the old one anyway -->
          <VCheckbox
            v-model="model.removeImage"
            name="removeImage"
            :label="$t('pages.ordersAdmin.bundles.removeImage')"
            :disabled="Boolean(model.image)"
            hide-details
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import { mdiClose, mdiPlus } from '@mdi/js'
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useOrderCatalogAdmin from '~/composables/pages/admin/useOrderCatalogAdmin'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parsePriceInput } from '~/utils/orderPrice'
import {
  type AdminOrderBundle,
  type AdminOrderItem,
  type OrderBundleBody,
} from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  ORDER_BUNDLE_MAX_CONTENTS,
  ORDER_DESCRIPTION_MAX_LENGTH,
  ORDER_LINE_MAX_QUANTITY,
  ORDER_NAME_MAX_LENGTH,
  ORDER_PRICE_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  modelValue: boolean
  // null adds a bundle
  data: AdminOrderBundle | null
  // what a bundle can hold: the items of the catalog, the ones switched off too
  items: AdminOrderItem[]
}

interface ContentForm {
  // keeps the fields in place while rows are removed
  key: number
  itemId: number | null
  // the text of the number field
  quantity: string
}

// The price is the text of its number field
interface BundleForm {
  name: string
  description: string
  // in euros
  price: string
  isActive: boolean
  contents: ContentForm[]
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

let nextKey = 0
const createContent = (itemId: number | null, quantity = 1): ContentForm => {
  nextKey += 1
  return { key: nextKey, itemId, quantity: String(quantity) }
}

const createForm = (): BundleForm =>
  props.data
    ? {
        name: props.data.name,
        description: props.data.description,
        price: formatPriceInput(props.data.price),
        isActive: props.data.isActive,
        contents: props.data.contents.map((content) =>
          createContent(content.itemId, content.quantity),
        ),
        image: null,
        removeImage: false,
      }
    : {
        name: '',
        description: '',
        price: '',
        isActive: true,
        contents: [createContent(null)],
        image: null,
        removeImage: false,
      }
const model = ref<BundleForm>(createForm())

// The form shows the bundle whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

const addContent = () => {
  model.value.contents.push(createContent(null))
}
const removeContent = (key: number) => {
  model.value.contents = model.value.contents.filter(
    (content) => content.key !== key,
  )
}

// Validation: the limits of the shared schema, so a value the backend refuses is refused here
const priceLimits = { min: 0, max: ORDER_PRICE_MAX / 100 }
const quantityLimits = { min: 1, max: ORDER_LINE_MAX_QUANTITY }

// the backend refuses a name of only spaces as well
const ruleName = (value: string) =>
  value.trim() === '' ? $i18n.t('pages.ordersAdmin.validation.required') : true
const rulePrice = (value: string) => {
  if (value.trim() === '') {
    return $i18n.t('pages.ordersAdmin.validation.required')
  }
  const price = parsePriceInput(value)
  return price !== null && price <= ORDER_PRICE_MAX
    ? true
    : $i18n.t('pages.ordersAdmin.validation.priceInvalid', priceLimits)
}
const ruleItem = (value: number | null) =>
  value === null ? $i18n.t('pages.ordersAdmin.validation.required') : true
// null for anything but a whole number in range
const parseQuantity = (value: string): number | null => {
  const text = value.trim()
  const quantity = /^\d+$/.test(text) ? Number(text) : null
  return quantity !== null &&
    quantity >= quantityLimits.min &&
    quantity <= quantityLimits.max
    ? quantity
    : null
}
const ruleQuantity = (value: string) =>
  parseQuantity(value) === null
    ? $i18n.t('pages.ordersAdmin.validation.quantityInvalid', quantityLimits)
    : true

// null for a price or a row the rules refuse, and for a bundle without a row, which has no field to refuse it
const toBody = (): OrderBundleBody | null => {
  const price = parsePriceInput(model.value.price)
  const contents: OrderBundleBody['contents'] = []
  for (const { itemId, quantity } of model.value.contents) {
    const parsed = parseQuantity(quantity)
    if (itemId === null || parsed === null) {
      return null
    }
    contents.push({ itemId, quantity: parsed })
  }
  if (price === null || !contents.length) {
    return null
  }
  return {
    name: model.value.name.trim(),
    description: model.value.description.trim(),
    price,
    isActive: model.value.isActive,
    contents,
  }
}

// The button is disabled while the requests are on their way, so a second click can't add the bundle twice
const isSaving = ref(false)
const onSubmit = async () => {
  const body = toBody()
  if (!body) {
    return
  }
  isSaving.value = true
  try {
    const response = await $catalog.apiSaveBundle(body, props.data?.id)
    if (!response) {
      return
    }
    // The bundle is saved whatever happens to its image, so the table shows it either way. The dialog closes, since
    // saving a new bundle again would add it twice.
    const { image, removeImage } = model.value
    if (image) {
      await $catalog.apiSetImage('bundles', response.id, image)
    } else if (removeImage) {
      await $catalog.apiRemoveImage('bundles', response.id)
    }
    $emit('saved')
    isDialogOpen.value = false
  } finally {
    isSaving.value = false
  }
}
</script>

<style lang="scss" scoped>
.bundle-dialog__contents {
  border: 0;
  padding: 0;
  margin: 0;
  min-width: 0;
}
</style>
