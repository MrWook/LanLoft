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
      <p class="mb-4" data-testid="balance-booking-now">
        {{
          $t('pages.ordersAdmin.counter.balanceNow', {
            balance: $n(balance / 100, 'currency'),
          })
        }}
      </p>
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
      <!-- a payout no longer starts at the whole balance, so a slip of the save button hands out no more than typed -->
      <div
        v-else
        class="balance-booking__presets"
        data-testid="balance-booking-presets"
      >
        <VBtn
          variant="tonal"
          data-testid="balance-booking-payout-all"
          :disabled="max < 1"
          @click="amount = formatPriceInput(max)"
        >
          {{
            $t('pages.ordersAdmin.counter.payoutAll', {
              balance: $n(max / 100, 'currency'),
            })
          }}
        </VBtn>
      </div>
      <VTextField
        v-model="amount"
        name="amount"
        inputmode="decimal"
        suffix="€"
        :label="$t('pages.ordersAdmin.counter.amount')"
        :rules="[ruleAmount]"
      />
      <p
        v-if="balanceAfter !== null"
        class="text-medium-emphasis"
        data-testid="balance-booking-after"
      >
        {{
          $t('pages.ordersAdmin.counter.balanceAfter', {
            balance: $n(balanceAfter / 100, 'currency'),
          })
        }}
      </p>
    </template>
  </DialogWrapper>
</template>

<script lang="ts" setup>
import DialogWrapper from '~/components/dialogs/DialogWrapper.vue'
import useOrderCounter from '~/composables/pages/admin/useOrderCounter'
import useModelWrapper from '~/composables/utils/useModelWrapper'
import { formatPriceInput, parseTypedPrice } from '~/utils/orderPrice'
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

// A payout hands back up to the balance, or as much as one booking takes. The text of the field, in euros, starts
// empty for both kinds: the whole balance is one tap on its button.
const amount = ref('')

// The form starts empty whenever the dialog opens, not from what was left in it when it closed
watch(isDialogOpen, (isOpen) => {
  if (isOpen) {
    amount.value = ''
  }
})
// null for anything the rule refuses; a text field, so a German keyboard's comma counts as the decimal separator
const toCents = (value: string): number | null => {
  const cents = parseTypedPrice(value)
  return cents !== null && cents >= 1 && cents <= max.value ? cents : null
}
// What the balance will be once the booking went through, null while the amount is refused
const balanceAfter = computed(() => {
  const cents = toCents(amount.value)
  if (cents === null) {
    return null
  }
  return props.kind === 'payout' ? props.balance - cents : props.balance + cents
})
const ruleAmount = (value: string) => {
  if (value.trim() === '') {
    return $i18n.t('form.validation.required')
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
