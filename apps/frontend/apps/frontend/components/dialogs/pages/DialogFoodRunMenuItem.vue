<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.foodRuns.menuItemDialog.header')"
    :edit-title="$t('pages.foodRuns.menuItemDialog.editHeader')"
    :is-edit="isEdit"
    :on-save="save"
    :on-edit="save"
  >
    <template #default>
      <VRow>
        <VCol cols="12">
          <VTextField
            v-model="model.name"
            name="name"
            :label="$t('pages.foodRuns.dialog.itemName')"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleRequireText]"
          />
        </VCol>
        <VCol cols="12">
          <VTextField
            v-model="model.price"
            name="price"
            :label="$t('pages.foodRuns.dialog.itemPrice')"
            inputmode="decimal"
            :rules="[rulePrice]"
          />
        </VCol>
      </VRow>
    </template>
  </DialogEditAdd>
</template>

<script lang="ts" setup>
import DialogEditAdd from '~/components/dialogs/DialogEditAdd.vue'
import useFormRules from '~/composables/utils/useFormRules'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parsePriceInput } from '~/utils/orderPrice'
import type { GetFoodRunResponse } from '@repo/shared/src/api/general/foodRuns/getFoodRun.schema'
import type { MenuItemFoodRunBody } from '@repo/shared/src/api/general/foodRuns/menuItemFoodRun.schema'
import {
  ORDER_NAME_MAX_LENGTH,
  ORDER_PRICE_MAX,
} from '@repo/shared/src/api/general/orders/orderTypes'

const { ruleRequire } = useFormRules()

interface Props {
  modelValue: boolean
  // The dish to change, null adds a new one.
  data: GetFoodRunResponse['menu'][number] | null
  // Resolve true once the dish is saved, which closes the dialog. Props, not emits, so the dialog awaits them.
  onSave?: (body: MenuItemFoodRunBody) => Promise<boolean>
  onEdit?: (body: MenuItemFoodRunBody) => Promise<boolean>
}

const props = defineProps<Props>()
defineEmits(['update:modelValue'])
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()

const isEdit = computed(() => props.data !== null)

interface MenuItemForm {
  name: string
  // The euros as typed, e.g. "9,50".
  price: string
}

const createForm = (): MenuItemForm =>
  props.data
    ? { name: props.data.name, price: formatPriceInput(props.data.price) }
    : { name: '', price: '' }

// The page reloads the run on every live update, which must not wipe what the person is typing, so the form starts
// over on every opening only.
const model = ref<MenuItemForm>(createForm())

watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

// A German keyboard types a comma, the catalog's parser takes a dot only.
const toCents = (price: string) => {
  const cents = parsePriceInput(price.replace(',', '.'))
  return cents !== null && cents <= ORDER_PRICE_MAX ? cents : null
}

// The server refuses names of only spaces as well.
const ruleRequireText = (value: string) => ruleRequire(value.trim())
const rulePrice = (value: string) =>
  toCents(value) !== null || $i18n.t('pages.foodRuns.dialog.priceInvalid')

const save = async () => {
  const body: MenuItemFoodRunBody = {
    name: model.value.name.trim(),
    // The form validated the price before it saved.
    price: toCents(model.value.price) ?? 0,
  }
  const isSaved = await (isEdit.value
    ? props.onEdit?.(body)
    : props.onSave?.(body))
  if (isSaved) {
    isDialogOpen.value = false
  }
}
</script>
