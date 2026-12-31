<template>
  <DialogWrapper
    v-model="isDialogOpen"
    :title="$t(`pages.ordersAdmin.counter.${kind}`)"
    :btn-primary-text="$t(`pages.ordersAdmin.counter.${kind}`)"
    :is-loading="isBooking"
    :max-width="480"
    @save="onSave"
  >
    <template #default>
      <div
        v-if="kind === 'topUp'"
        class="balance-booking__presets"
        data-testid="balance-booking-presets"
      >
        <VBtn
          v-for="cents in TOP_UP_PRESETS"
          :key="cents"
          variant="tonal"
          :data-testid="`balance-booking-preset-${cents}`"
          @click="amount = formatPriceInput(cents)"
        >
          {{ $n(cents / 100, 'currency') }}
        </VBtn>
      </div>
      <VTextField
        v-model="amount"
        name="amount"
        type="number"
        step="0.01"
        min="0.01"
        :max="max / 100"
        :label="$t('pages.ordersAdmin.counter.amount')"
        :rules="[ruleAmount]"
      />
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parsePriceInput } from '~/utils/orderPrice'
import { BALANCE_AMOUNT_MAX } from '@repo/shared/src/api/general/orders/orderTypes'

// The counter takes cash in for the balance of an attendee (top-up) or hands it back (payout)
interface Props {
  modelValue: boolean
  kind: 'topUp' | 'payout'
  userId: number
  // in cents
  balance: number
}

// in cents
const TOP_UP_PRESETS = [500, 1000, 2000, 5000]

const props = defineProps<Props>()
const $emit = defineEmits<{
  'update:modelValue': [isOpen: boolean]
  // the balance after the booking, in cents
  'booked': [balance: number]
}>()
const isDialogOpen = useModelWrapper<boolean>(props)
const $i18n = useI18n()
const $counter = useOrderCounter()

// Validation: the limits of the shared schema, a payout also the balance
const max = computed(() =>
  props.kind === 'payout'
    ? Math.min(props.balance, BALANCE_AMOUNT_MAX)
    : BALANCE_AMOUNT_MAX,
)

// A payout hands back up to the balance, by default all of it, or as much as one booking takes. The text of the
// number field, in euros.
const createAmount = () =>
  props.kind === 'payout' ? formatPriceInput(max.value) : ''
const amount = ref(createAmount())

// The form starts from the balance whenever the dialog opens, not from what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    amount.value = createAmount()
  }
})
// null for anything the rule refuses
const toCents = (value: string): number | null => {
  const cents = parsePriceInput(value)
  return cents !== null && cents >= 1 && cents <= max.value ? cents : null
}
const ruleAmount = (value: string) => {
  if (value.trim() === '') {
    return $i18n.t('pages.ordersAdmin.validation.required')
  }
  return toCents(value) === null
    ? $i18n.t('pages.ordersAdmin.validation.amountInvalid', {
        min: $i18n.n(1 / 100, 'currency'),
        max: $i18n.n(max.value / 100, 'currency'),
      })
    : true
}

// The button is disabled while the request is on its way, so a second click can't book the money twice
const isBooking = ref(false)
const onSave = async () => {
  const cents = toCents(amount.value)
  // the rule refuses it before, this keeps a bypassed validation from sending it
  if (cents === null) {
    return
  }
  isBooking.value = true
  try {
    const response = await $counter.apiBook(props.userId, props.kind, cents)
    if (response) {
      $emit('booked', response.balance)
      isDialogOpen.value = false
    }
  } finally {
    isBooking.value = false
  }
}
</script>

<style lang="scss" scoped>
.balance-booking__presets {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}
</style>
