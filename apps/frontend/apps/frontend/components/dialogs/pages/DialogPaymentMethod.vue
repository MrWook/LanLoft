<template>
  <DialogEditAdd
    v-model="isDialogOpen"
    :title="$t('pages.ordersAdmin.paymentMethods.header')"
    :edit-title="$t('pages.ordersAdmin.paymentMethods.editHeader')"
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
            :label="$t('pages.ordersAdmin.paymentMethods.name')"
            :counter="ORDER_NAME_MAX_LENGTH"
            :maxlength="ORDER_NAME_MAX_LENGTH"
            :rules="[ruleName]"
          />
        </VCol>
        <VCol cols="12">
          <VSelect
            v-model="model.kind"
            name="kind"
            :items="kindOptions"
            :label="$t('pages.ordersAdmin.paymentMethods.kind')"
            hide-details="auto"
          />
        </VCol>
        <VCol cols="12">
          <VSwitch
            v-model="model.isActive"
            name="isActive"
            color="primary"
            :label="$t('pages.ordersAdmin.paymentMethods.isActive')"
            hide-details="auto"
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
import { type AdminPaymentMethod } from '@repo/shared/src/api/admin/orders/orderCatalogAdmin.schema'
import {
  ORDER_NAME_MAX_LENGTH,
  PaymentMethodKind,
} from '@repo/shared/src/api/general/orders/orderTypes'

interface Props {
  modelValue: boolean
  // null adds a payment method
  data: AdminPaymentMethod | null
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

interface PaymentMethodForm {
  name: string
  isActive: boolean
  kind: PaymentMethodKind
}

const createForm = (): PaymentMethodForm =>
  props.data
    ? {
        name: props.data.name,
        isActive: props.data.isActive,
        kind: props.data.kind,
      }
    : { name: '', isActive: true, kind: PaymentMethodKind.MANUAL }
const model = ref<PaymentMethodForm>(createForm())

// A new payment method is a manual one until the admin picks the balance
const kindOptions = computed(() =>
  Object.values(PaymentMethodKind).map((kind) => ({
    title: $i18n.t(`pages.ordersAdmin.paymentMethods.kinds.${kind}`),
    value: kind,
  })),
)

// The form shows the payment method whenever the dialog opens, not what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    model.value = createForm()
  }
})

// the backend refuses a name of only spaces as well
const ruleName = (value: string) =>
  value.trim() === '' ? $i18n.t('pages.ordersAdmin.validation.required') : true

// The button is disabled while the request is on its way, so a second click can't add the method twice
const isSaving = ref(false)
const onSubmit = async () => {
  isSaving.value = true
  try {
    const response = await $catalog.apiSavePaymentMethod(
      {
        name: model.value.name.trim(),
        isActive: model.value.isActive,
        kind: model.value.kind,
      },
      props.data?.id,
    )
    if (response) {
      $emit('saved')
      isDialogOpen.value = false
    }
  } finally {
    isSaving.value = false
  }
}
</script>
